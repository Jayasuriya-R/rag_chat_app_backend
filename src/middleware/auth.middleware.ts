import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.config';
import { AppError } from '../utils/app-error';

export interface AuthTokenPayload {
  userId: number;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}

const JWT_ALGORITHM = 'HS256' as const;

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign({ userId: payload.userId, email: payload.email }, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError('Authentication token missing', 401));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next(new AppError('Authentication token missing', 401));
    return;
  }

  try {
    // Pin the algorithm so tokens signed with "none" or another alg are rejected.
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] }) as AuthTokenPayload;
    if (typeof decoded.userId !== 'number') {
      throw new Error('Malformed token payload');
    }
    req.user = { userId: decoded.userId, email: decoded.email };
    next();
  } catch (err) {
    req.log?.warn('JWT verification failed', {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    next(new AppError('Invalid or expired authentication token', 401));
  }
}
