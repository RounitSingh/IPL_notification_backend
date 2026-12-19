import { Router } from 'express';
import { pool } from '../../db/client.js';

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', database: 'up' });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'down' });
  }
});

export default router;
