import http from 'node:http';
import chalk from 'chalk';
import figlet from 'figlet';
import app from './app.js';
import config from './config.js';
import { pool } from './db/client.js';
import { initSocket } from './socket.js';
import { startOutboxListener, stopOutboxListener } from './changes/outboxListener.js';

const start = async () => {
  try {
    await pool.query('select 1');
    console.log(chalk.green('✅ Database connected'));
  } catch (err) {
    console.error(chalk.red('❌ Database connection failed'), err.message);
    process.exit(1);
  }

  const server = http.createServer(app);
  const io = initSocket(server);

  server.listen(config.port, async () => {
    console.log(chalk.blue.bold(figlet.textSync('IPL Live')));
    console.log(chalk.yellow.bold(`🚀 API + Socket.IO listening on http://localhost:${config.port}/api`));
    await startOutboxListener();
  });

  const shutdown = async () => {
    await stopOutboxListener();
    io.close();
    server.close(() => pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start();
