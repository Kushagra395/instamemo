import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._:-]{1,128}$/;

export function resolveRequestId(req: IncomingMessage): string {
  const incoming = req.headers[REQUEST_ID_HEADER];

  if (typeof incoming === 'string' && SAFE_REQUEST_ID_PATTERN.test(incoming)) {
    return incoming;
  }

  return randomUUID();
}
