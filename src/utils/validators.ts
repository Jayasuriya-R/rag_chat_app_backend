import { AppError } from './app-error';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function assertUuid(value: unknown, label = 'id'): string {
  if (!isUuid(value)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
  return value;
}

export function isEmail(value: string): boolean {
  return value.length <= 180 && EMAIL_RE.test(value);
}
