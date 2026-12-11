import { NextFunction, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { clearAuthCookie, setAuthCookie } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';

const authService = new AuthService();

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { name, email, password } = req.body ?? {};
    const { token, user } = await authService.register(name, email, password);
    setAuthCookie(res, token);
    // The token is deliberately NOT returned in the body: it only ever lives in the httpOnly cookie.
    sendSuccess(res, { user }, 'Account created successfully', 201);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email, password } = req.body ?? {};
    const { token, user } = await authService.login(email, password);
    setAuthCookie(res, token);
    sendSuccess(res, { user }, 'Logged in successfully');
  } catch (err) {
    next(err);
  }
}

export async function logout(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    clearAuthCookie(res);
    sendSuccess(res, null, 'Logged out');
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const profile = await authService.getProfile(req.user!.userId);
    sendSuccess(res, profile);
  } catch (err) {
    next(err);
  }
}
