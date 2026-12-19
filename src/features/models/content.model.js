import { z } from 'zod';
import { optionalText, season, url } from './common.model.js';

const nonEmpty = (schema) => schema.refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

// ---- players ----
const playerFields = {
  season,
  name: z.string().trim().min(2).max(100),
  role: z.enum(['batter', 'bowler', 'all_rounder', 'wicket_keeper']),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
  nationality: optionalText(60),
  isOverseas: z.boolean().optional(),
  photoUrl: url(),
};
export const playerCreateSchema = z.object(playerFields).strict();
export const playerUpdateSchema = nonEmpty(z.object(playerFields).partial().strict());

// ---- news ----
const status = z.enum(['draft', 'published']);
const newsFields = {
  category: optionalText(60),
  title: z.string().trim().min(3).max(200),
  summary: optionalText(500),
  body: z.string().max(50_000).nullable().optional(),
  coverUrl: url(),
  status: status.optional(),
};
export const newsCreateSchema = z.object(newsFields).strict();
export const newsUpdateSchema = nonEmpty(z.object(newsFields).partial().strict());

// ---- videos ----
const videoFields = {
  category: optionalText(60),
  title: z.string().trim().min(3).max(200),
  videoUrl: z.string().trim().min(1).max(2048),
  thumbnailUrl: url(),
  durationSec: z.number().int().min(0).nullable().optional(),
  status: status.optional(),
};
export const videoCreateSchema = z.object(videoFields).strict();
export const videoUpdateSchema = nonEmpty(z.object(videoFields).partial().strict());

// ---- matches ----
const matchFields = {
  season,
  homeTeamId: z.uuid(),
  awayTeamId: z.uuid(),
  venue: optionalText(200),
  startsAt: z.iso.datetime({ offset: true }).nullable().optional(),
  status: z.enum(['scheduled', 'live', 'completed']).optional(),
  homeScore: optionalText(30),
  awayScore: optionalText(30),
  result: optionalText(200),
};
const differentTeams = (v) => !v.homeTeamId || !v.awayTeamId || v.homeTeamId !== v.awayTeamId;
export const matchCreateSchema = z
  .object(matchFields)
  .strict()
  .refine(differentTeams, { message: 'Home and away teams must differ', path: ['awayTeamId'] });
export const matchUpdateSchema = nonEmpty(z.object(matchFields).partial().strict()).refine(differentTeams, {
  message: 'Home and away teams must differ',
  path: ['awayTeamId'],
});
