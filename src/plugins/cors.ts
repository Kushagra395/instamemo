import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { REQUEST_ID_HEADER } from '../lib/request-id.js';

export async function registerCors(
  app: FastifyInstance,
  config: Pick<AppConfig, 'corsOrigins'>
): Promise<void> {
  const allowedOrigins = new Set(config.corsOrigins);

  await app.register(cors, {
    origin: (origin, callback) => {
      // Allow non-browser requests (no Origin header, e.g., curl, health checks, server-to-server).
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER]
  });
}
