import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env.config';
import v1Routes from './routes/v1';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { requestLogger } from './middleware/request-logger.middleware';
import { apiLimiter } from './middleware/rate-limit.middleware';
import { AppError } from './utils/app-error';
import { csrfProtection } from './middleware/auth.middleware';

const app = express();

// Required behind nginx / a load balancer so req.ip and rate limiting use the real client IP.
if (env.trustProxy > 0) {
  app.set('trust proxy', env.trustProxy);
}
app.disable('x-powered-by');

app.use(requestLogger);
app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: (origin, callback) => {
      // Non-browser clients (curl, server-to-server) send no Origin header.
      if (!origin || env.corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new AppError('Origin not allowed by CORS', 403));
      }
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api', apiLimiter);
app.use('/api', csrfProtection);
app.use('/api/v1', v1Routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
