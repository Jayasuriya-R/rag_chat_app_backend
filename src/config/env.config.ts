import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

function toBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function toInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && value !== undefined && value !== '' ? n : fallback;
}

export const env = {
  port: toInt(process.env.PORT, 5000),
  nodeEnv,
  isProduction,
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: toInt(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || 'virallens_docs',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    poolMax: toInt(process.env.DB_POOL_MAX, 10),
    // Set DB_AUTO_SYNC=false once you manage the schema with migrations.
    autoSync: toBool(process.env.DB_AUTO_SYNC, true),
    logSql: toBool(process.env.LOG_SQL, false),
    ssl: toBool(process.env.DB_SSL, false),
  },
  qdrant: {
    url: process.env.QDRANT_URL || 'http://localhost:6333',
    apiKey: process.env.QDRANT_API_KEY || undefined,
    collection: process.env.QDRANT_COLLECTION || 'user_documents',
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    embedModel: process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001',
    chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash',
    requestTimeoutMs: toInt(process.env.GEMINI_TIMEOUT_MS, 45000),
  },
  // Comma-separated list of allowed origins, e.g. "https://app.example.com,https://admin.example.com"
  corsOrigins: (process.env.CORS_ORIGIN || 'https://ragchatappfrontend.vercel.app/')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  // Number of reverse proxies in front of the app (nginx, ALB, Cloudflare...). Needed for correct client IPs.
  trustProxy: toInt(process.env.TRUST_PROXY, isProduction ? 1 : 0),
  cookie: {
    // Session cookie. "lax" works when the UI and API share a registrable domain (app.x.com + api.x.com, or localhost ports).
    // Use "none" only when they are on different sites; it requires HTTPS.
    sameSite: (['lax', 'strict', 'none'].includes((process.env.COOKIE_SAMESITE || '').toLowerCase())
      ? (process.env.COOKIE_SAMESITE || '').toLowerCase()
      : 'lax') as 'lax' | 'strict' | 'none',
    secure: toBool(process.env.COOKIE_SECURE, isProduction),
    domain: process.env.COOKIE_DOMAIN || undefined,
  },
  log: {
    level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
    toFile: toBool(process.env.LOG_TO_FILE, false),
    dir: process.env.LOG_DIR || 'logs',
  },
};

/**
 * Fails fast at boot when the configuration is unsafe for production.
 * Returns the list of problems so the caller can log them with the logger.
 */
export function validateEnv(): string[] {
  const problems: string[] = [];

  if (!env.gemini.apiKey) {
    problems.push('GEMINI_API_KEY is not set');
  }

  if (isProduction) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      problems.push('JWT_SECRET must be set and at least 32 characters in production');
    }
    if (process.env.JWT_SECRET === 'dev-secret-change-me' || process.env.JWT_SECRET === 'change-me-in-production') {
      problems.push('JWT_SECRET is still a placeholder value');
    }
    if (!env.db.password) {
      problems.push('DB_PASSWORD must be set in production');
    }
    if (env.corsOrigins.includes('*')) {
      problems.push('CORS_ORIGIN must not be "*" because credentials are enabled');
    }
  }

  if (env.cookie.sameSite === 'none' && !env.cookie.secure) {
    problems.push('COOKIE_SAMESITE=none requires COOKIE_SECURE=true');
  }

  return problems;
}
