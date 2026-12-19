// The only place that decides who hears about a change.
// event = { eventId, entity, entityId, teamId, operation, before, after, changedAt }
import { and, count, eq, inArray } from 'drizzle-orm';
import { db } from '../db/client.js';
import { notifications, subscriptions, teams } from '../db/schema.js';
import { diffTeam, filterForSubscription } from './changeDiff.js';
import { contentMessage, teamChangeMessage } from './messages.js';
import { emitToAdmins, emitToAll, emitToTeam, emitToUser } from '../socket.js';

const ENTITY_TOPIC = { players: 'squad', news: 'news', videos: 'videos', matches: 'matches' };
const ROLE_LABEL = { batter: 'Batter', bowler: 'Bowler', all_rounder: 'All-rounder', wicket_keeper: 'Wicket-keeper' };
const IGNORED_COLUMNS = new Set(['updated_at', 'created_at']);

const fmt = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
  return String(v);
};

const changedColumns = (before, after) =>
  Object.keys(after || {}).filter(
    (k) => !IGNORED_COLUMNS.has(k) && JSON.stringify(before?.[k] ?? null) !== JSON.stringify(after?.[k] ?? null),
  );

const teamLookup = async (ids) => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await db
    .select({ id: teams.id, name: teams.name, shortName: teams.shortName })
    .from(teams)
    .where(inArray(teams.id, unique));
  return new Map(rows.map((r) => [r.id, r]));
};

/** Teams that should hear about this event (a match concerns both sides). */
const affectedTeamIds = (event) => {
  const row = event.after || event.before || {};
  if (event.entity === 'teams') return [event.teamId];
  if (event.entity === 'matches') return [row.home_team_id, row.away_team_id].filter(Boolean);
  return [event.teamId];
};

const matchLabel = (row, lookup) => {
  const home = lookup.get(row.home_team_id)?.shortName ?? 'TBD';
  const away = lookup.get(row.away_team_id)?.shortName ?? 'TBD';
  return `${home} v ${away}`;
};

/**
 * Describe a content change (players/news/videos/matches).
 * Returns null when fans should not hear about it (draft edits, unpublish).
 * { action: 'upsert' | 'remove', summary, changes: [{ field, oldValue, newValue }] }
 */
const describeContent = (event, lookup) => {
  const { entity, operation, before, after } = event;
  const topic = ENTITY_TOPIC[entity];
  const row = after || before;

  if (entity === 'players') {
    const label = `${row.name}${row.jersey_number != null ? ` #${row.jersey_number}` : ''}`;
    if (operation === 'insert') {
      return {
        action: 'upsert',
        summary: `added ${label} (${ROLE_LABEL[row.role] ?? row.role}, ${row.season})`,
        changes: [{ field: topic, oldValue: null, newValue: row.name }],
      };
    }
    if (operation === 'delete') {
      return { action: 'remove', summary: `removed ${label}`, changes: [{ field: topic, oldValue: row.name, newValue: null }] };
    }
    const cols = changedColumns(before, after);
    if (!cols.length) return null;
    return {
      action: 'upsert',
      summary: `updated ${label} (${cols.map((c) => c.replace(/_/g, ' ')).join(', ')})`,
      changes: [{ field: topic, oldValue: before.name, newValue: after.name }],
    };
  }

  if (entity === 'news' || entity === 'videos') {
    const wasPub = before?.status === 'published';
    const isPub = after?.status === 'published';
    const noun = entity === 'news' ? 'story' : 'video';
    if (operation === 'delete' || (wasPub && !isPub)) {
      // Removed or unpublished: the open page drops it, but nobody is notified.
      return wasPub ? { action: 'remove', silent: true, summary: `${noun} removed: ${row.title}`, changes: [] } : null;
    }
    if (!isPub) return null; // drafts stay quiet
    if (!wasPub) {
      return {
        action: 'upsert',
        summary: `new ${noun}: ${row.title}`,
        changes: [{ field: topic, oldValue: null, newValue: row.title }],
      };
    }
    if (!changedColumns(before, after).length) return null;
    return {
      action: 'upsert',
      summary: `${noun} updated: ${row.title}`,
      changes: [{ field: topic, oldValue: before.title, newValue: after.title }],
    };
  }

  if (entity === 'matches') {
    const label = matchLabel(row, lookup);
    if (operation === 'insert') {
      const when = row.starts_at ? new Date(row.starts_at).toUTCString().slice(0, 16) : 'date TBC';
      return {
        action: 'upsert',
        summary: `new fixture ${label} · ${when}`,
        changes: [{ field: topic, oldValue: null, newValue: label }],
      };
    }
    if (operation === 'delete') {
      return { action: 'remove', summary: `fixture removed: ${label}`, changes: [{ field: topic, oldValue: label, newValue: null }] };
    }
    const cols = changedColumns(before, after);
    if (!cols.length) return null;
    let detail;
    if (after.result && before.result !== after.result) detail = after.result;
    else if (before.status !== after.status) detail = `match is now ${after.status}`;
    else if (cols.some((c) => c.endsWith('_score')))
      detail = `${fmt(after.home_score)} vs ${fmt(after.away_score)}`;
    else detail = `updated (${cols.map((c) => c.replace(/_/g, ' ')).join(', ')})`;
    return {
      action: 'upsert',
      summary: `${label}: ${detail}`,
      changes: [{ field: topic, oldValue: null, newValue: detail }],
    };
  }
  return null;
};


/** Short human summary for the admin change log, shared with the REST endpoint. */
export const summarizeEvent = (event, lookup = new Map()) => {
  if (event.entity === 'teams') {
    if (event.operation === 'insert') return `team created: ${event.after?.name}`;
    if (event.operation === 'delete') return `team deleted: ${event.before?.name}`;
    const changes = diffTeam(event.before, event.after);
    return changes.length ? changes.map((c) => `${c.field}: ${fmt(c.newValue)}`).join(', ') : 'no visible change';
  }
  return describeContent(event, lookup)?.summary ?? 'draft change (not published)';
};

export const lookupTeamsForEvents = (events) =>
  teamLookup(events.flatMap((e) => affectedTeamIds(e)));

/** Store one notification per matching subscriber, then emit the rows actually inserted. */
const fanOut = async (event, teamId, teamName, buildFor) => {
  const subs = await db.select().from(subscriptions).where(eq(subscriptions.teamId, teamId));
  const rows = [];
  for (const sub of subs) {
    const built = buildFor(sub);
    if (!built) continue;
    rows.push({
      userId: sub.userId,
      teamId,
      teamName,
      eventId: event.eventId,
      operation: event.operation,
      changes: built.changes,
      message: built.message,
      changedAt: new Date(event.changedAt),
    });
  }
  if (!rows.length) return [];
  const inserted = await db.insert(notifications).values(rows).onConflictDoNothing().returning();
  for (const n of inserted) {
    const [{ value }] = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, n.userId), eq(notifications.read, false)));
    emitToUser(n.userId, 'notification:new', { notification: n, unreadCount: value });
    emitToUser(n.userId, 'notification:unread-count', { count: value });
  }
  return inserted;
};

export const processEvent = async (event) => {
  const lookup = await teamLookup(affectedTeamIds(event));
  let notified = 0;

  if (event.entity === 'teams') {
    const teamId = event.teamId;
    if (event.operation === 'update') {
      const changes = diffTeam(event.before, event.after);
      const teamName = event.after.name;
      if (changes.length) {
        const inserted = await fanOut(event, teamId, teamName, (sub) => {
          const mine = filterForSubscription(sub.fields, changes);
          return mine.length ? { changes: mine, message: teamChangeMessage(teamName, mine) } : null;
        });
        notified = inserted.length;
      }
      const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
      emitToAll('team:updated', { teamId, team: team ?? null });
    } else {
      // insert / delete: no subscribers yet (or already cascaded away); open lists just refresh.
      const [team] = event.operation === 'insert' ? await db.select().from(teams).where(eq(teams.id, teamId)) : [];
      emitToAll('team:updated', { teamId, team: team ?? null, operation: event.operation });
    }
  } else {
    const described = describeContent(event, lookup);
    if (described) {
      const item = described.action === 'remove' ? { id: event.entityId } : event.after;
      for (const teamId of affectedTeamIds(event)) {
        emitToTeam(teamId, 'team:content', { teamId, entity: event.entity, action: described.action, item });
        if (described.silent) continue;
        const team = lookup.get(teamId);
        const teamName = team?.name ?? 'Team';
        const message = contentMessage({ ...event, teamId }, lookup);
        const inserted = await fanOut(event, teamId, teamName, (sub) =>
          filterForSubscription(sub.fields, described.changes).length ? { changes: described.changes, message } : null,
        );
        notified += inserted.length;
      }
    }
  }

  emitToAdmins('admin:change', {
    id: event.eventId,
    entity: event.entity,
    operation: event.operation,
    teamId: event.teamId,
    teamShortName: lookup.get(event.teamId)?.shortName ?? event.after?.short_name ?? event.before?.short_name ?? null,
    summary: summarizeEvent(event, lookup),
    notified,
    changedAt: event.changedAt,
  });
  return notified;
};
