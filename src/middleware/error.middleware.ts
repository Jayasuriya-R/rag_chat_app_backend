import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { UniqueConstraintError, ValidationError } from 'sequelize';
import { env } from '../config/env.config';
import { logger } from '../config/logger';
import { AppError } from '../utils/app-error';

interface HttpLikeError extends Error {
  status?: number;
  statusCode?: number;
  type?: string;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    requestId: req.id,
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const log = req.log ?? logger;
  const requestId = req.id;

  const send = (status: number, message: string) => {
    if (res.headersSent) return;
    res.status(status).json({ success: false, message, requestId });
  };

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      log.error('Operational error', { error: err.message, stack: err.stack, status: err.statusCode });
    } else {
      log.warn('Request rejected', { reason: err.message, status: err.statusCode });
    }
    send(err.statusCode, err.message);
    return;
  }

  if (err instanceof multer.MulterError) {
    log.warn('Upload rejected', { code: err.code, reason: err.message });
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large (max 25 MB)'
        : `File upload error: ${err.message}`;
    send(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message);
    return;
  }

  if (err instanceof UniqueConstraintError) {
    log.warn('Unique constraint violated', { fields: Object.keys(err.fields ?? {}) });
    send(409, 'A record with these details already exists');
    return;
  }

  if (err instanceof ValidationError) {
    log.warn('Model validation failed', { reason: err.message });
    send(400, 'Invalid data provided');
    return;
  }

  const httpErr = err as HttpLikeError;
  if (httpErr?.type === 'entity.parse.failed') {
    log.warn('Malformed JSON body');
    send(400, 'Malformed JSON in request body');
    return;
  }
  if (httpErr?.type === 'entity.too.large') {
    log.warn('Request body too large');
    send(413, 'Request body is too large');
    return;
  }

  log.error('Unhandled error', {
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
    method: req.method,
    path: req.originalUrl.split('?')[0],
  });

  // Never leak internals to clients in production.
  const message =
    env.isProduction || !(err instanceof Error) ? 'Internal Server Error' : err.message;
  send(500, message);
}
