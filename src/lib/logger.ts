import type { FastifyLoggerOptions } from 'fastify';
import type { PinoLoggerOptions } from 'fastify/types/logger.js';
import type { AppConfig } from '../config/env.js';

export function buildLoggerOptions(
  config: Pick<AppConfig, 'logLevel' | 'serviceName' | 'nodeEnv'>
): FastifyLoggerOptions & PinoLoggerOptions {
  return {
    level: config.logLevel,
    base: {
      service: config.serviceName,
      env: config.nodeEnv
    },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.access_token',
        '*.accessToken',
        '*.client_secret',
        '*.clientSecret',
        '*.password',
        '*.databaseUrl'
      ],
      censor: '[REDACTED]'
    }
  };
}
