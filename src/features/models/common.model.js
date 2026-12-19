import { z } from 'zod';

export const optionalText = (max = 500) => z.string().trim().max(max).nullable().optional();
export const url = () => z.string().trim().max(2048).nullable().optional(); // absolute link or /uploads/... path
export const season = z.coerce.number().int().min(2008).max(2100);

/** ?limit=12&before=<ISO date> keyset pagination */
export const pageQuery = (defaultLimit = 12, maxLimit = 50) =>
  z.object({
    limit: z.coerce.number().int().min(1).max(maxLimit).default(defaultLimit),
    before: z.iso.datetime({ offset: true }).optional(),
  });

export const seasonQuery = z.object({ season: season.optional() });

export const changeListQuery = z.object({
  teamId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(30),
});
