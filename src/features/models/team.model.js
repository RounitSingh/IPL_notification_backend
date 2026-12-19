import { z } from 'zod';
import { optionalText, url } from './common.model.js';

const statsSchema = z
  .object({
    matches: z.number().int().min(0),
    wins: z.number().int().min(0),
    losses: z.number().int().min(0),
    points: z.number().int(),
    netRunRate: z.number(),
  })
  .partial()
  .strict();

const socialsSchema = z
  .object({ website: url(), facebook: url(), instagram: url(), x: url() })
  .partial()
  .strict();

const teamFields = {
  name: z.string().trim().min(2).max(100),
  shortName: z.string().trim().min(2).max(10).toUpperCase(),
  city: optionalText(100),
  homeGround: optionalText(200),
  owner: optionalText(200),
  captain: optionalText(100),
  coach: optionalText(100),
  titles: z.number().int().min(0).optional(),
  titleYears: z.array(z.number().int().min(2008).max(2100)).optional(),
  logoUrl: url(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a hex colour like #004BA0')
    .nullable()
    .optional(),
  socials: socialsSchema.optional(),
  stats: statsSchema.optional(),
};

export const teamCreateSchema = z.object(teamFields).strict();

// stats and socials are partial: { stats: { points: 14 } } merges into the stored JSON.
export const teamUpdateSchema = z
  .object({ ...teamFields, name: teamFields.name.optional(), shortName: teamFields.shortName.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
