import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import config from '../config.js';
import * as schema from './schema.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: config.env === 'production' ? 20 : 10,
  ...(config.env === 'production' && { ssl: { rejectUnauthorized: false } }),
});

export const db = drizzle(pool, { schema });

export default db;
