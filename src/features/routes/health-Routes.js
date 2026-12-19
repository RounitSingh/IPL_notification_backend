import { Router } from 'express';
import { pool } from '../../db/client.js';
import { listenerStatus } from '../../changes/outboxListener.js';
import { socketStats } from '../../socket.js';

const router = Router();

router.get('/health', async (_req, res) => {
  const listener = listenerStatus();
  const sockets = socketStats();
  try {
    await pool.query('select 1');
    res.status(listener.connected ? 200 : 503).json({
      status: listener.connected ? 'ok' : 'degraded',
      database: 'up',
      listener,
      sockets,
    });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'down', listener, sockets });
  }
});

export default router;
