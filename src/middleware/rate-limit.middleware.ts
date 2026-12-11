import rateLimit from 'express-rate-limit';

const base = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
};

export const apiLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, max: 300 });

// Brute-force protection for login/register.
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
});

// Each chat call costs an embedding + an LLM call.
export const chatLimiter = rateLimit({ ...base, windowMs: 60 * 1000, max: 20 });

// Each upload costs many embedding calls.
export const uploadLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, max: 30 });
