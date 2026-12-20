import 'dotenv/config';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { EnvValidationError, loadEnv } from './config/env.js';

function registerGracefulShutdown(app: FastifyInstance, timeoutMs: number): void {
  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    app.log.info({ signal }, 'Shutdown signal received; closing server');

    const forceExitTimer = setTimeout(() => {
      app.log.error({ timeoutMs }, 'Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, timeoutMs);
    forceExitTimer.unref();

    try {
      await app.close();
      clearTimeout(forceExitTimer);
      app.log.info({ signal }, 'Server closed cleanly');
      process.exit(0);
    } catch (error) {
      clearTimeout(forceExitTimer);
      app.log.error({ err: error, signal }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

async function main(): Promise<void> {
  const config = loadEnv();
  const app = await buildApp(config);

  registerGracefulShutdown(app, config.shutdownTimeoutMs);

  await app.listen({ host: config.host, port: config.port });
  app.log.info(
    {
      host: config.host,
      port: config.port,
      corsOrigins: config.corsOrigins,
      databaseConfigured: Boolean(config.databaseUrl)
    },
    'InstaWrapp backend started'
  );
}

main().catch((error: unknown) => {
  if (error instanceof EnvValidationError) {
    console.error(error.message);
    process.exit(1);
  }

  console.error('Failed to start InstaWrapp backend:', error);
  process.exit(1);
});
