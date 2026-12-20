import { z } from 'zod';

const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
const LOG_LEVEL_VALUES = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const parseStrictInt = (fieldName: string, min: number, max: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === '') {
      return undefined;
    }
    return value;
  }, z.string().regex(/^\d+$/, `${fieldName} must be an integer between ${min} and ${max}`).transform((raw) => Number.parseInt(raw, 10)).pipe(z.number().int().min(min, `${fieldName} must be at least ${min}`).max(max, `${fieldName} must be at most ${max}`)));

const parseCorsOrigins = (value: string): string[] => {
  const entries = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return entries;
};

const isValidHttpOrigin = (origin: string): boolean => {
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === origin;
  } catch {
    return false;
  }
};

const corsOriginsSchema = z
  .string()
  .default('http://localhost:3000')
  .superRefine((value, ctx) => {
    const origins = parseCorsOrigins(value);

    if (origins.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'CORS_ORIGINS must include at least one allowed origin'
      });
      return;
    }

    for (const origin of origins) {
      if (origin === '*') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'CORS_ORIGINS cannot contain wildcard "*" when credentials are enabled'
        });
        continue;
      }

      if (!isValidHttpOrigin(origin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Invalid origin "${origin}". Use exact http(s) origin without trailing slash (e.g. http://localhost:3000)`
        });
      }
    }
  })
  .transform(parseCorsOrigins);

const envSchema = z
  .object({
    NODE_ENV: z.enum(NODE_ENV_VALUES).default('development'),
    HOST: z.string().trim().min(1, 'HOST cannot be empty').default('0.0.0.0'),
    PORT: parseStrictInt('PORT', 1, 65535).default(3001),
    LOG_LEVEL: z.enum(LOG_LEVEL_VALUES).default('info'),
    SERVICE_NAME: z.string().trim().min(1, 'SERVICE_NAME cannot be empty').default('instawrapp-backend'),
    SHUTDOWN_TIMEOUT_MS: parseStrictInt('SHUTDOWN_TIMEOUT_MS', 1000, 60000).default(10000),
    CORS_ORIGINS: corsOriginsSchema,
    DATABASE_URL: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value === '' ? undefined : value))
      .refine(
        (value) =>
          value === undefined ||
          value.startsWith('postgres://') ||
          value.startsWith('postgresql://'),
        'DATABASE_URL must start with postgres:// or postgresql://'
      )
  })
  .transform((env) => ({
    nodeEnv: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    serviceName: env.SERVICE_NAME,
    shutdownTimeoutMs: env.SHUTDOWN_TIMEOUT_MS,
    corsOrigins: env.CORS_ORIGINS,
    databaseUrl: env.DATABASE_URL
  }));

export type AppConfig = z.output<typeof envSchema>;

export interface EnvIssue {
  variable: string;
  message: string;
}

export class EnvValidationError extends Error {
  public readonly issues: EnvIssue[];

  constructor(issues: EnvIssue[]) {
    const formatted = issues.map((issue) => `  - ${issue.variable}: ${issue.message}`).join('\n');
    super(`Invalid environment configuration:\n${formatted}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

export function parseEnv(rawEnv: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const issues: EnvIssue[] = result.error.issues.map((issue) => ({
      variable: issue.path.length > 0 ? issue.path.join('.') : 'ENV',
      message: issue.message
    }));
    throw new EnvValidationError(issues);
  }

  return result.data;
}

export function loadEnv(): AppConfig {
  return parseEnv(process.env);
}
