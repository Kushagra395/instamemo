import type { FastifyInstance } from 'fastify';
import { REQUEST_ID_HEADER } from '../lib/request-id.js';

export function registerRequestId(app: FastifyInstance): void {
  app.addHook('onSend', (request, reply, payload, done) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
    done(null, payload);
  });
}
