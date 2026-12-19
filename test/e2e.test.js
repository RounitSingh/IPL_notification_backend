// End-to-end against a running server and real Postgres:
//   npm run dev   (in another terminal)   then   npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import dotenv from 'dotenv';
import { io } from 'socket.io-client';

dotenv.config();

const BASE = process.env.TEST_BASE_URL || `http://localhost:${process.env.PORT || 4000}`;
const API = `${BASE}/api`;
const ADMIN = { email: process.env.ADMIN_EMAIL || 'admin@ipl.local', password: process.env.ADMIN_PASSWORD || 'admin12345' };

const call = async (method, path, token, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return data;
};

const register = async (label) => {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.local`;
  return call('POST', '/auth/register', null, { name: `Test ${label}`, email, password: 'password123' });
};

const connect = (token) =>
  new Promise((resolve, reject) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });

/** Collect notification:new events for `ms` milliseconds. */
const collect = (socket, ms = 2500) =>
  new Promise((resolve) => {
    const got = [];
    const onNew = (p) => got.push(p.notification);
    socket.on('notification:new', onNew);
    setTimeout(() => {
      socket.off('notification:new', onNew);
      resolve(got);
    }, ms);
  });

let admin, team, fanA, fanB, sockA, sockB, original;

before(async () => {
  admin = await call('POST', '/auth/login', null, ADMIN);
  const { teams } = await call('GET', '/teams', admin.token);
  team = teams.find((t) => t.shortName === 'MI') ?? teams[0];
  original = { captain: team.captain, coach: team.coach, points: team.stats?.points ?? 0 };
  fanA = await register('fanA');
  fanB = await register('fanB');
  await call('POST', '/subscriptions', fanA.token, { teamId: team.id }); // whole team
  await call('POST', '/subscriptions', fanB.token, { teamId: team.id, fields: ['captain'] }); // field-level
  sockA = await connect(fanA.token);
  sockB = await connect(fanB.token);
});

after(async () => {
  sockA?.close();
  sockB?.close();
  if (admin && team) {
    await call('PATCH', `/admin/teams/${team.id}`, admin.token, {
      captain: original.captain,
      coach: original.coach,
      stats: { points: original.points },
    });
  }
  // Remove the throwaway fans this run created (their subscriptions and notifications cascade).
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  await client.query(`DELETE FROM users WHERE email LIKE '%@test.local'`);
  await client.end();
});

test('coach change reaches only the whole-team subscriber', async () => {
  const [a, b] = await Promise.all([
    collect(sockA),
    collect(sockB),
    call('PATCH', `/admin/teams/${team.id}`, admin.token, { coach: `Coach ${Date.now()}` }),
  ]);
  assert.equal(a.length, 1);
  assert.equal(a[0].changes[0].field, 'coach');
  assert.equal(b.length, 0);
});

test('captain + coach in one update: field subscriber sees only captain', async () => {
  const [a, b] = await Promise.all([
    collect(sockA),
    collect(sockB),
    call('PATCH', `/admin/teams/${team.id}`, admin.token, { captain: `Captain ${Date.now()}`, coach: `Coach ${Date.now()}` }),
  ]);
  assert.equal(a.length, 1);
  assert.deepEqual(a[0].changes.map((c) => c.field).sort(), ['captain', 'coach']);
  assert.equal(b.length, 1);
  assert.deepEqual(b[0].changes.map((c) => c.field), ['captain']);
});

test('raw SQL write (bypassing the API) is detected', async () => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const [a] = await Promise.all([
    collect(sockA),
    client.query(`UPDATE teams SET stats = jsonb_set(stats, '{points}', to_jsonb($1::int)) WHERE id = $2`, [
      original.points + 2,
      team.id,
    ]),
  ]);
  await client.end();
  assert.equal(a.length, 1);
  assert.equal(a[0].changes[0].field, 'stats.points');
});

test('offline user finds missed notifications in the inbox', async () => {
  sockB.close();
  await call('PATCH', `/admin/teams/${team.id}`, admin.token, { captain: `Offline ${Date.now()}` });
  await new Promise((r) => setTimeout(r, 1500));
  const inbox = await call('GET', '/notifications?unread=true', fanB.token);
  assert.ok(inbox.unreadCount >= 1);
  assert.ok(/is the new captain of|has been named captain/.test(inbox.notifications[0].message));
  await call('POST', '/notifications/read-all', fanB.token);
  const after = await call('GET', '/notifications?unread=true', fanB.token);
  assert.equal(after.unreadCount, 0);
});

test('publishing news notifies a news subscriber, drafts stay quiet', async () => {
  const fanC = await register('fanC');
  await call('POST', '/subscriptions', fanC.token, { teamId: team.id, fields: ['news'] });
  const sockC = await connect(fanC.token);
  const [draft] = await Promise.all([
    collect(sockC, 1500),
    call('POST', `/admin/teams/${team.id}/news`, admin.token, { title: 'Draft story test', status: 'draft' }).then(
      (r) => (fanC.draftId = r.news.id),
    ),
  ]);
  assert.equal(draft.length, 0);
  const [pub] = await Promise.all([
    collect(sockC, 2000),
    call('PATCH', `/admin/news/${fanC.draftId}`, admin.token, { status: 'published' }),
  ]);
  assert.equal(pub.length, 1);
  assert.match(pub[0].message, /published a new story: “Draft story test”/);
  await call('DELETE', `/admin/news/${fanC.draftId}`, admin.token);
  sockC.close();
});
