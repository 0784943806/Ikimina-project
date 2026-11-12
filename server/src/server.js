import { createApp } from './app.js';
import { config, validateConfig } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';

async function start() {
  try {
    validateConfig();
    await connectDB(config.mongoUri);
    const app = createApp();
    const server = app.listen(config.port, () => {
      console.log(`API listening on http://localhost:${config.port}`);
      console.log(`Environment: ${config.nodeEnv}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

start();
