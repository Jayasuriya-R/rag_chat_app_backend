import { Sequelize } from 'sequelize';
import { env } from './env.config';
import { logger } from './logger';

const sslEnabled = Boolean(env.db.ssl);

export const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'mysql',
  logging: env.db.logSql ? (sql, timing) => logger.debug('sql', { sql, timingMs: timing }) : false,
  benchmark: env.db.logSql,
  dialectOptions: {
    allowPublicKeyRetrieval: true,
    connectTimeout: 15000,
    ...(sslEnabled
      ? {
          ssl: {
            minVersion: 'TLSv1.2',
            rejectUnauthorized: true,
          },
        }
      : {}),
  },
  pool: {
    max: env.db.poolMax,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});