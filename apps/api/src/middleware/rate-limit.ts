import rateLimit from 'express-rate-limit';

/**
 * Standard rate-limiter: 120 req/min per IP.
 * Health checks are excluded so monitoring tools don't get throttled.
 */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1_000, // 1 minute
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/health',
  message: {
    error: 'Too many requests.',
    retryAfter: 'Check the Retry-After header.',
  },
});
