import { CookieOptions, NextFunction, Request, Response } from 'express';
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
export const AUTH_COOKIE = 'vl_session';

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign({ userId: payload.userId, email: payload.email }, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function baseCookieOptions(): CookieOptions {
  return {
    httpOnly: true, // not readable from JavaScript, so XSS cannot steal the session
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
    domain: env.cookie.domain,
    path: '/',
  };
}

/** Stores the JWT in an httpOnly cookie whose lifetime matches the token's own expiry. */
export function setAuthCookie(res: Response, token: string): void {
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const maxAge = decoded?.exp ? Math.max(0, decoded.exp * 1000 - Date.now()) : undefined;
  res.cookie(AUTH_COOKIE, token, { ...baseCookieOptions(), maxAge });
}

export function clearAuthCookie(res: Response): void {
  // Attributes must match the ones used when the cookie was set, or the browser keeps it.
  res.clearCookie(AUTH_COOKIE, baseCookieOptions());
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie sessions. For any state-changing request that carries the session cookie:
 *  1. the Origin header (when present) must be one of our allowed origins, and
 *  2. the custom "X-Requested-With: fetch" header must be present. A cross-site form cannot set it,
 *     and a cross-site fetch would need a CORS preflight that we only approve for allowed origins.
 * SameSite on the cookie is the first layer; this is the second.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || !req.cookies?.[AUTH_COOKIE]) {
    next();
    return;
  }

  const origin = req.get('origin');
  if (origin && !env.corsOrigins.includes(origin)) {
    req.log?.warn('CSRF check failed: origin not allowed', { origin });
    next(new AppError('Request origin not allowed', 403));
    return;
  }

  if (req.get('x-requested-with') !== 'fetch') {
    req.log?.warn('CSRF check failed: missing X-Requested-With header');
    next(new AppError('Missing required request header', 403));
    return;
  }

  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[AUTH_COOKIE] as string | undefined;

  if (!token) {
    next(new AppError('Authentication required', 401));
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
    next(new AppError('Invalid or expired session', 401));
  }
}
