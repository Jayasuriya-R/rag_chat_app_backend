import fs from 'fs';
import path from 'path';
import winston from 'winston';
import { env } from './env.config';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

// Anything with these key names is masked before it reaches a log sink.
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'authorization',
  'cookie',
  'apikey',
  'api_key',
  'jwt',
  'secret',
  'x-api-key',
]);

function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object' || depth > 6) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : redact(val, depth + 1);
  }
  return out;
}

const redactFormat = winston.format((info) => {
  const { level, message, ...meta } = info as Record<string, unknown>;
  const cleaned = redact(meta) as Record<string, unknown>;
  return Object.assign(info, cleaned);
});

const devFormat = printf(({ level, message, timestamp: ts, stack, ...meta }) => {
  const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} ${level}: ${stack || message}${extra}`;
});

const transports: winston.transport[] = [
  new winston.transports.Console({
    format: env.isProduction
      ? combine(timestamp(), errors({ stack: true }), redactFormat(), json())
      : combine(colorize(), timestamp({ format: 'HH:mm:ss' }), errors({ stack: true }), redactFormat(), devFormat),
  }),
];

if (env.log.toFile) {
  const dir = path.resolve(process.cwd(), env.log.dir);
  fs.mkdirSync(dir, { recursive: true });
  const fileFormat = combine(timestamp(), errors({ stack: true }), redactFormat(), json());
  transports.push(
    new winston.transports.File({
      filename: path.join(dir, 'error.log'),
      level: 'error',
      format: fileFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(dir, 'combined.log'),
      format: fileFormat,
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    })
  );
}

export const logger = winston.createLogger({
  level: env.log.level,
  defaultMeta: { service: 'virallens-api' },
  transports,
  exitOnError: false,
});

export function childLogger(scope: string, meta: Record<string, unknown> = {}): winston.Logger {
  return logger.child({ scope, ...meta });
}
