import Fastify, { type FastifyInstance } from 'fastify';
import type { AppConfig } from './config/env.js';
import { buildLoggerOptions } from './lib/logger.js';
import { resolveRequestId } from './lib/request-id.js';
import { registerCors } from './plugins/cors.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerRequestId } from './plugins/request-id.js';
import { registerHealthRoutes } from './routes/health.js';

export interface BuildAppOptions {
  registerRoutes?: (app: FastifyInstance) => void | Promise<void>;
}

export async function buildApp(
  config: AppConfig,
  options: BuildAppOptions = {}
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: buildLoggerOptions(config),
    genReqId: resolveRequestId,
    // Disable Fastify's raw header bypass so genReqId always validates incoming x-request-id.
    requestIdHeader: false,
    trustProxy: true
  });

  registerRequestId(app);
  registerErrorHandler(app);
  await registerCors(app, config);

  registerHealthRoutes(app, config);

  if (options.registerRoutes) {
    await options.registerRoutes(app);
  }

  return app;
}
