import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  config: Pick<AppConfig, 'serviceName' | 'nodeEnv'>
): void {
  app.get('/health', (_request, reply) => {
    return reply.code(200).send({
      status: 'ok',
      service: config.serviceName,
      env: config.nodeEnv,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime())
    });
  });
}
