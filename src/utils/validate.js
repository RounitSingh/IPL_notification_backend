import { z } from 'zod';
import { badRequest } from './httpError.js';

/** Parse `input` with a Zod schema, throwing a 400 HttpError with per-field details on failure. */
export const validate = (schema, input) => {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw badRequest(
      'Validation failed',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
};

const uuidSchema = z.uuid('Invalid id');

/** Validate a uuid route parameter. */
export const parseId = (value) => validate(uuidSchema, value);
