/**
 * Security middleware bundle
 * Helmet, rate limiting, request logging
 */
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";

/** Helmet — sets secure HTTP headers */
export const helmetMiddleware = helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false, // disabled for API-only usage
});

/** Global rate limiter — 200 req/min per IP */
export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too Many Requests", message: "Rate limit exceeded", statusCode: 429 },
});

/** Upload rate limiter — 10 uploads/min per IP */
export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too Many Requests", message: "Upload rate limit exceeded", statusCode: 429 },
});

/** No-op auth stub — Sprint 1 has no auth, always passes */
export const authStub: RequestHandler = (_req, _res, next) => {
  next();
};
