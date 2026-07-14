import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  helmetMiddleware,
  globalRateLimiter,
} from "./middleware/security";
import { errorHandler } from "./middleware/error-handler";
import { requestIdMiddleware } from "./core/api/request-id";

const app: Express = express();

// Request IDs + Correlation IDs (must be first — other middleware reads res.locals)
app.use(requestIdMiddleware);

// Security
app.use(helmetMiddleware);
app.use(globalRateLimiter);

// Request logging
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// CORS — all origins in dev; restrict in production
app.use(
  cors({
    origin:
      process.env["NODE_ENV"] === "production"
        ? process.env["ALLOWED_ORIGINS"]?.split(",") ?? false
        : true,
    credentials: true,
  }),
);

// Body parsing
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Routes
app.use("/api", router);

// Central error handler — must be last
app.use(errorHandler);

export default app;
