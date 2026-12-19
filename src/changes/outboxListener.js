// LISTEN on a dedicated connection (not from the pool), then replay team_changes from the cursor.
// Only the outbox id travels in NOTIFY; the outbox itself is the source of truth, so a restart
// or a dropped connection catches up with nothing lost.
import pg from 'pg';
import { asc, gt, sql } from 'drizzle-orm';
import config from '../config.js';
import { db } from '../db/client.js';
import { teamChanges, watcherState } from '../db/schema.js';
import { processEvent } from '../core/notifier.js';

const CHANNEL = 'team_changes';
const WATCHER = 'teams';
const BATCH = 100;
const SAFETY_POLL_MS = 30_000;

const state = {
  connected: false,
  lastChangeId: 0,
  lastProcessedAt: null,
  lastError: null,
};

let client = null;
let draining = false;
let drainAgain = false;
let reconnectTimer = null;
let pollTimer = null;
let stopped = false;
let backoff = 1000;

const loadCursor = async () => {
  await db.insert(watcherState).values({ name: WATCHER, lastChangeId: 0 }).onConflictDoNothing();
  const [row] = await db.select().from(watcherState).where(sql`${watcherState.name} = ${WATCHER}`);
  state.lastChangeId = Number(row?.lastChangeId ?? 0);
};

const saveCursor = async (id) => {
  await db
    .update(watcherState)
    .set({ lastChangeId: id, updatedAt: new Date() })
    .where(sql`${watcherState.name} = ${WATCHER}`);
  state.lastChangeId = id;
};

const toEvent = (row) => ({
  eventId: row.id,
  entity: row.entity,
  entityId: row.entityId,
  teamId: row.teamId,
  operation: row.operation,
  before: row.oldRow,
  after: row.newRow,
  changedAt: row.changedAt,
});

/** Process every outbox row after the cursor, one at a time in id order. Re-entrant calls coalesce. */
export const drain = async () => {
  if (draining) {
    drainAgain = true;
    return;
  }
  draining = true;
  try {
    do {
      drainAgain = false;
      for (;;) {
        const rows = await db
          .select()
          .from(teamChanges)
          .where(gt(teamChanges.id, state.lastChangeId))
          .orderBy(asc(teamChanges.id))
          .limit(BATCH);
        if (!rows.length) break;
        for (const row of rows) {
          try {
            await processEvent(toEvent(row));
          } catch (err) {
            // A poison event must not block the stream forever; log and move on.
            console.error(`[outbox] failed to process event #${row.id}:`, err);
          }
          await saveCursor(row.id); // saved after the event is fully processed
          state.lastProcessedAt = new Date();
        }
      }
    } while (drainAgain);
  } catch (err) {
    state.lastError = err.message;
    console.error('[outbox] drain failed:', err.message);
  } finally {
    draining = false;
  }
};

const scheduleReconnect = () => {
  if (stopped || reconnectTimer) return;
  state.connected = false;
  const wait = backoff;
  backoff = Math.min(backoff * 2, 30_000);
  console.warn(`[outbox] listener disconnected, reconnecting in ${wait} ms`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, wait);
};

const connect = async () => {
  if (stopped) return;
  const c = new pg.Client({ connectionString: config.databaseUrl });
  c.on('error', (err) => {
    state.lastError = err.message;
    c.removeAllListeners();
    c.end().catch(() => {});
    if (client === c) client = null;
    scheduleReconnect();
  });
  c.on('end', () => {
    if (client === c) {
      client = null;
      scheduleReconnect();
    }
  });
  c.on('notification', (msg) => {
    if (msg.channel === CHANNEL) drain();
  });
  try {
    await c.connect();
    await c.query(`LISTEN ${CHANNEL}`);
    client = c;
    state.connected = true;
    state.lastError = null;
    backoff = 1000;
    console.log('[outbox] listening on channel team_changes');
    await drain(); // catch up on anything written while we were away
  } catch (err) {
    state.lastError = err.message;
    c.removeAllListeners();
    c.end().catch(() => {});
    scheduleReconnect();
  }
};

export const startOutboxListener = async () => {
  stopped = false;
  await loadCursor();
  await connect();
  pollTimer = setInterval(drain, SAFETY_POLL_MS); // covers a silently dead connection
};

export const stopOutboxListener = async () => {
  stopped = true;
  clearInterval(pollTimer);
  clearTimeout(reconnectTimer);
  if (client) {
    const c = client;
    client = null;
    c.removeAllListeners();
    await c.end().catch(() => {});
  }
  state.connected = false;
};

export const listenerStatus = () => ({ ...state });
