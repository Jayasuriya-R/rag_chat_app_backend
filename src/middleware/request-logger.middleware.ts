import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import type { Logger } from 'winston';
import { logger } from '../config/logger';

declare global {
  namespace Express {
    interface Request {
      id: string;
      log: Logger;
    }
  }
}

const SKIP_PATHS = new Set(['/api/v1/health']);

/**
 * Assigns a request id (honouring a sane inbound X-Request-Id), attaches a
 * request-scoped logger, and logs one line per finished request.
 * Query strings are never logged because they can carry tokens.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.header('x-request-id');
  req.id = inbound && /^[\w-]{8,64}$/.test(inbound) ? inbound : crypto.randomUUID();
  req.log = logger.child({ requestId: req.id });
  res.setHeader('X-Request-Id', req.id);

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    if (SKIP_PATHS.has(req.path) && res.statusCode < 400) return;

    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

    req.log.log(level, 'request completed', {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      userId: req.user?.userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      contentLength: res.getHeader('content-length'),
    });
  });

  next();
}
