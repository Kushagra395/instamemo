import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { REQUEST_ID_HEADER } from '../src/lib/request-id.js';

describe('GET /health, request ID, and CORS', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('returns HTTP 200 with service metadata and generated x-request-id', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      SERVICE_NAME: 'instawrapp-backend'
    });
    app = await buildApp(config);

    const response = await app.inject({
      method: 'GET',
      url: '/health'
    });

    expect(response.statusCode).toBe(200);
    expect(typeof response.headers[REQUEST_ID_HEADER]).toBe('string');

    const body = response.json<{
      status: string;
      service: string;
      env: string;
      timestamp: string;
      uptimeSeconds: number;
    }>();

    expect(body.status).toBe('ok');
    expect(body.service).toBe('instawrapp-backend');
    expect(body.env).toBe('test');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('echoes valid incoming x-request-id and replaces unsafe values', async () => {
    const config = parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    app = await buildApp(config);

    const validResponse = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { [REQUEST_ID_HEADER]: 'req_abc-123.test' }
    });
    expect(validResponse.headers[REQUEST_ID_HEADER]).toBe('req_abc-123.test');

    const unsafeResponse = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { [REQUEST_ID_HEADER]: 'bad id with spaces / <script>' }
    });
    expect(unsafeResponse.headers[REQUEST_ID_HEADER]).not.toBe('bad id with spaces / <script>');
    expect(typeof unsafeResponse.headers[REQUEST_ID_HEADER]).toBe('string');
  });

  it('applies configured CORS allowlist headers', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      CORS_ORIGINS: 'https://app.instawrapp.com'
    });
    app = await buildApp(config);

    const allowed = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://app.instawrapp.com' }
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('https://app.instawrapp.com');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const disallowed = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://evil.example.com' }
    });
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
  });
});
