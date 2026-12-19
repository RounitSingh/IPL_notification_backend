import chalk from 'chalk';
import figlet from 'figlet';
import app from './app.js';
import config from './config.js';
import { pool } from './db/client.js';

const start = async () => {
  try {
    await pool.query('select 1');
    console.log(chalk.green('✅ Database connected'));
  } catch (err) {
    console.error(chalk.red('❌ Database connection failed'), err.message);
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(chalk.blue.bold(figlet.textSync('IPL Live')));
    console.log(chalk.yellow.bold(`🚀 API listening on http://localhost:${config.port}/api`));
  });

  const shutdown = () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start();
