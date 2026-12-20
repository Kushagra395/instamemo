import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseEnv } from '../src/config/env.js';

describe('environment configuration validation', () => {
  it('returns sensible defaults for minimal valid development config', () => {
    const config = parseEnv({});

    expect(config).toEqual({
      nodeEnv: 'development',
      host: '0.0.0.0',
      port: 3001,
      logLevel: 'info',
      serviceName: 'instawrapp-backend',
      shutdownTimeoutMs: 10000,
      corsOrigins: ['http://localhost:3000'],
      databaseUrl: undefined
    });
  });

  it('parses valid explicit environment variables including multiple CORS origins', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      SERVICE_NAME: 'instawrapp-api',
      SHUTDOWN_TIMEOUT_MS: '15000',
      CORS_ORIGINS: 'https://instawrapp.app, https://staging.instawrapp.app',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/instawrapp?sslmode=require'
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(8080);
    expect(config.logLevel).toBe('warn');
    expect(config.serviceName).toBe('instawrapp-api');
    expect(config.shutdownTimeoutMs).toBe(15000);
    expect(config.corsOrigins).toEqual([
      'https://instawrapp.app',
      'https://staging.instawrapp.app'
    ]);
    expect(config.databaseUrl).toBe(
      'postgresql://user:pass@localhost:5432/instawrapp?sslmode=require'
    );
  });

  it('throws a readable error when multiple variables are invalid', () => {
    let caught: unknown;
    try {
      parseEnv({
        NODE_ENV: 'staging',
        PORT: 'not-a-port',
        LOG_LEVEL: 'verbose',
        CORS_ORIGINS: 'not-a-url',
        DATABASE_URL: 'mysql://localhost/db'
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EnvValidationError);
    const err = caught as EnvValidationError;

    expect(err.message).toContain('Invalid environment configuration:');
    expect(err.message).toContain('NODE_ENV');
    expect(err.message).toContain('PORT');
    expect(err.message).toContain('LOG_LEVEL');
    expect(err.message).toContain('CORS_ORIGINS');
    expect(err.message).toContain('DATABASE_URL');
    expect(err.issues.length).toBeGreaterThanOrEqual(5);
  });

  it('rejects out-of-range ports', () => {
    expect(() => parseEnv({ PORT: '0' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ PORT: '70000' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ PORT: '3001.5' })).toThrow(EnvValidationError);
  });

  it('rejects wildcard and trailing-slash CORS origins', () => {
    expect(() => parseEnv({ CORS_ORIGINS: '*' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ CORS_ORIGINS: 'http://localhost:3000/' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ CORS_ORIGINS: '   ' })).toThrow(EnvValidationError);
  });
});
