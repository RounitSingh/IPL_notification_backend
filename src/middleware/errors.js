import { HttpError } from '../utils/httpError.js';

export const notFoundHandler = (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
};

// Postgres error codes worth turning into client errors. Drizzle wraps driver errors, so look at `cause` too.
const PG_ERRORS = {
  23505: [409, 'A record with these values already exists'],
  23503: [400, 'A referenced record does not exist'],
  '22P02': [400, 'Invalid input value'],
  23514: [400, 'Value violates a check constraint'],
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.details && { details: err.details }) });
  }
  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 100 MB)' : err.message;
    return res.status(400).json({ error: message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON body' });
  }
  const pg = err.cause?.code ? err.cause : err;
  const mapped = PG_ERRORS[pg.code];
  if (mapped) {
    return res.status(mapped[0]).json({ error: mapped[1], details: [{ constraint: pg.constraint, detail: pg.detail }] });
  }
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
};
