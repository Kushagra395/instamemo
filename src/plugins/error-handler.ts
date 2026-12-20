import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { AppError, type ErrorCode } from '../lib/errors.js';

interface ErrorResponseBody {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

function buildErrorBody(
  code: ErrorCode,
  message: string,
  requestId: string,
  details?: unknown
): ErrorResponseBody {
  const body: ErrorResponseBody = {
    error: {
      code,
      message,
      requestId
    }
  };

  if (details !== undefined) {
    body.error.details = details;
  }

  return body;
}

function isFastifyError(error: unknown): error is FastifyError {
  return error instanceof Error && ('validation' in error || 'statusCode' in error);
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    return reply
      .code(404)
      .send(
        buildErrorBody(
          'NOT_FOUND',
          `Route ${request.method} ${request.url} not found`,
          request.id
        )
      );
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode >= 500) {
        request.log.error({ err: error, code: error.code }, 'Application error');
      } else {
        request.log.warn({ err: error, code: error.code }, 'Client error');
      }

      const message = error.expose ? error.message : 'An unexpected error occurred';
      const details = error.expose ? error.details : undefined;

      return reply
        .code(error.statusCode)
        .send(buildErrorBody(error.code, message, request.id, details));
    }

    if (error instanceof ZodError) {
      const issues = error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message
      }));

      request.log.warn({ issues }, 'Zod validation error');

      return reply
        .code(400)
        .send(buildErrorBody('VALIDATION_ERROR', 'Validation failed', request.id, issues));
    }

    if (isFastifyError(error)) {
      if (error.validation) {
        request.log.warn({ validation: error.validation }, 'Request validation error');
        return reply
          .code(400)
          .send(
            buildErrorBody('VALIDATION_ERROR', 'Request validation failed', request.id, error.validation)
          );
      }

      if (typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500) {
        request.log.warn({ err: error }, 'HTTP client error');
        const code: ErrorCode = error.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST';
        return reply
          .code(error.statusCode)
          .send(buildErrorBody(code, error.message, request.id));
      }
    }

    request.log.error({ err: error }, 'Unhandled server error');

    return reply
      .code(500)
      .send(buildErrorBody('INTERNAL_SERVER_ERROR', 'An unexpected error occurred', request.id));
  });
}
