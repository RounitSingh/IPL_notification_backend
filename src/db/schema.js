import { sql } from 'drizzle-orm';
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  bigint,
  bigserial,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const roleEnum = pgEnum('user_role', ['user', 'admin']);
export const playerRoleEnum = pgEnum('player_role', ['batter', 'bowler', 'all_rounder', 'wicket_keeper']);
export const contentStatusEnum = pgEnum('content_status', ['draft', 'published']);
export const matchStatusEnum = pgEnum('match_status', ['scheduled', 'live', 'completed']);

const timestamptz = (name) => timestamp(name, { withTimezone: true });
const createdAt = () => timestamptz('created_at').defaultNow().notNull();
const updatedAt = () => timestamptz('updated_at').defaultNow().notNull().$onUpdate(() => new Date());

export const DEFAULT_STATS = { matches: 0, wins: 0, losses: 0, points: 0, netRunRate: 0 };

// ---------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(), // stored lowercased
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('user'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// teams (watched by the change trigger)
// ---------------------------------------------------------------------------
export const teams = pgTable('teams', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  shortName: text('short_name').notNull().unique(),
  city: text('city'),
  homeGround: text('home_ground'), // shown as Venue
  owner: text('owner'),
  captain: text('captain'),
  coach: text('coach'),
  titles: integer('titles').notNull().default(0),
  titleYears: integer('title_years').array().notNull().default(sql`'{}'::integer[]`),
  logoUrl: text('logo_url'),
  primaryColor: text('primary_color'),
  socials: jsonb('socials').notNull().default({}), // { website, facebook, instagram, x }
  stats: jsonb('stats').notNull().default(DEFAULT_STATS), // { matches, wins, losses, points, netRunRate }
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// players (squad, watched)
// ---------------------------------------------------------------------------
export const players = pgTable(
  'players',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    season: integer('season').notNull(),
    name: text('name').notNull(),
    role: playerRoleEnum('role').notNull(),
    jerseyNumber: integer('jersey_number'),
    nationality: text('nationality'),
    isOverseas: boolean('is_overseas').notNull().default(false),
    photoUrl: text('photo_url'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('players_team_season_role_idx').on(t.teamId, t.season, t.role),
    uniqueIndex('players_team_season_jersey_uq').on(t.teamId, t.season, t.jerseyNumber),
  ],
);

// ---------------------------------------------------------------------------
// news (watched)
// ---------------------------------------------------------------------------
export const news = pgTable(
  'news',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    category: text('category'),
    title: text('title').notNull(),
    summary: text('summary'),
    body: text('body'), // Markdown
    coverUrl: text('cover_url'),
    status: contentStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamptz('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('news_team_status_published_idx').on(t.teamId, t.status, t.publishedAt.desc())],
);

// ---------------------------------------------------------------------------
// videos (watched)
// ---------------------------------------------------------------------------
export const videos = pgTable(
  'videos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    category: text('category'),
    title: text('title').notNull(),
    videoUrl: text('video_url').notNull(), // uploaded MP4 or external link
    thumbnailUrl: text('thumbnail_url'),
    durationSec: integer('duration_sec'),
    status: contentStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamptz('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('videos_team_status_published_idx').on(t.teamId, t.status, t.publishedAt.desc())],
);

// ---------------------------------------------------------------------------
// matches (watched)
// ---------------------------------------------------------------------------
export const matches = pgTable(
  'matches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    season: integer('season').notNull(),
    homeTeamId: uuid('home_team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    awayTeamId: uuid('away_team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    venue: text('venue'),
    startsAt: timestamptz('starts_at'),
    status: matchStatusEnum('status').notNull().default('scheduled'),
    homeScore: text('home_score'), // e.g. 182/6 (20)
    awayScore: text('away_score'),
    result: text('result'), // e.g. CSK won by 6 wickets
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('matches_home_starts_idx').on(t.homeTeamId, t.startsAt),
    index('matches_away_starts_idx').on(t.awayTeamId, t.startsAt),
  ],
);

// ---------------------------------------------------------------------------
// subscriptions
// ---------------------------------------------------------------------------
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    fields: text('fields').array().notNull().default(sql`'{}'::text[]`), // empty = whole team
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('subscriptions_user_team_uq').on(t.userId, t.teamId),
    index('subscriptions_team_idx').on(t.teamId),
  ],
);

// ---------------------------------------------------------------------------
// notifications (one row per user per change)
// ---------------------------------------------------------------------------
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').references(() => teams.id, { onDelete: 'set null' }), // history survives a team delete
    teamName: text('team_name'),
    eventId: bigint('event_id', { mode: 'number' }).notNull(), // team_changes.id that produced it
    operation: text('operation').notNull(),
    changes: jsonb('changes').notNull().default([]), // [{ field, oldValue, newValue }], only this user's fields
    message: text('message').notNull(),
    read: boolean('read').notNull().default(false),
    changedAt: timestamptz('changed_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('notifications_user_event_uq').on(t.userId, t.eventId),
    index('notifications_user_read_created_idx').on(t.userId, t.read, t.createdAt.desc()),
  ],
);

// ---------------------------------------------------------------------------
// team_changes (outbox, written only by the log_change() trigger)
// ---------------------------------------------------------------------------
export const teamChanges = pgTable('team_changes', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), // ordered, replayable event id
  entity: text('entity').notNull(), // teams | players | news | videos | matches
  entityId: uuid('entity_id'),
  teamId: uuid('team_id'), // no FK: must survive the team's deletion
  operation: text('operation').notNull(), // insert | update | delete
  oldRow: jsonb('old_row'),
  newRow: jsonb('new_row'),
  changedAt: timestamptz('changed_at').defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// watcher_state (the outbox listener's cursor)
// ---------------------------------------------------------------------------
export const watcherState = pgTable('watcher_state', {
  name: text('name').primaryKey(),
  lastChangeId: bigint('last_change_id', { mode: 'number' }).notNull().default(0),
  updatedAt: updatedAt(),
});
