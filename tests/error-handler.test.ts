import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { BadRequestError, ConflictError, InternalServerError } from '../src/lib/errors.js';
import { REQUEST_ID_HEADER } from '../src/lib/request-id.js';

describe('centralized error handling', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  const createTestApp = async (): Promise<FastifyInstance> => {
    const config = parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
    return buildApp(config, {
      registerRoutes: (instance) => {
        instance.get('/test/bad-request', () => {
          throw new BadRequestError('Invalid time window', { field: 'year' });
        });

        instance.get('/test/conflict', () => {
          throw new ConflictError('Ingestion run already in progress');
        });

        instance.get('/test/zod', () => {
          const schema = z.object({ year: z.number().int().min(2010) });
          schema.parse({ year: 1999 });
          return { ok: true };
        });

        instance.get('/test/internal-app-error', () => {
          throw new InternalServerError('Secret internal DB failure details');
        });

        instance.get('/test/unhandled', () => {
          throw new Error('Sensitive stack/internal detail');
        });

        instance.post(
          '/test/schema-validation',
          {
            schema: {
              body: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', minLength: 1 }
                }
              }
            }
          },
          () => ({ ok: true })
        );
      }
    });
  };

  it('returns consistent 404 payload for unknown routes', async () => {
    app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/does-not-exist'
    });

    expect(response.statusCode).toBe(404);
    const body = response.json<{
      error: { code: string; message: string; requestId: string };
    }>();
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.message).toContain('/does-not-exist');
    expect(body.error.requestId).toBe(response.headers[REQUEST_ID_HEADER]);
  });

  it('formats exposed AppError subclasses with details', async () => {
    app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/test/bad-request'
    });

    expect(response.statusCode).toBe(400);
    const body = response.json<{
      error: { code: string; message: string; details: unknown; requestId: string };
    }>();
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.message).toBe('Invalid time window');
    expect(body.error.details).toEqual({ field: 'year' });
    expect(body.error.requestId).toBeTruthy();

    const conflictResponse = await app.inject({
      method: 'GET',
      url: '/test/conflict'
    });
    expect(conflictResponse.statusCode).toBe(409);
    expect(conflictResponse.json<{ error: { code: string } }>().error.code).toBe('CONFLICT');
  });

  it('formats ZodError as 400 VALIDATION_ERROR', async () => {
    app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/test/zod'
    });

    expect(response.statusCode).toBe(400);
    const body = response.json<{
      error: { code: string; message: string; details: Array<{ path: string; message: string }> };
    }>();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details[0]?.path).toBe('year');
  });

  it('formats Fastify JSON schema validation errors as 400 VALIDATION_ERROR', async () => {
    app = await createTestApp();

    const response = await app.inject({
      method: 'POST',
      url: '/test/schema-validation',
      payload: {}
    });

    expect(response.statusCode).toBe(400);
    const body = response.json<{
      error: { code: string; message: string };
    }>();
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('masks internal error details on 500 AppError and unhandled errors', async () => {
    app = await createTestApp();

    const appErrResponse = await app.inject({
      method: 'GET',
      url: '/test/internal-app-error'
    });
    expect(appErrResponse.statusCode).toBe(500);
    expect(appErrResponse.json<{ error: { code: string; message: string } }>().error).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred'
    });
    expect(appErrResponse.body).not.toContain('Secret internal DB failure details');

    const unhandledResponse = await app.inject({
      method: 'GET',
      url: '/test/unhandled'
    });
    expect(unhandledResponse.statusCode).toBe(500);
    expect(
      unhandledResponse.json<{ error: { code: string; message: string } }>().error
    ).toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred'
    });
    expect(unhandledResponse.body).not.toContain('Sensitive stack/internal detail');
  });

  it('returns 400 for malformed JSON request bodies', async () => {
    app = await createTestApp();

    const response = await app.inject({
      method: 'POST',
      url: '/test/schema-validation',
      headers: { 'content-type': 'application/json' },
      payload: '{bad json'
    });

    expect(response.statusCode).toBe(400);
    expect(response.json<{ error: { code: string } }>().error.code).toBe('BAD_REQUEST');
  });
});
