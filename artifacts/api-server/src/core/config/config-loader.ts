/**
 * Atlas OS — Configuration Loader
 *
 * Reads environment variables, applies defaults, and validates against
 * AtlasConfigSchema. This is the ONLY place that reads process.env.
 *
 * Usage:
 *   const config = configLoader.load();
 *   config.server.port; // 8080
 */
import { AtlasConfigSchema, type AtlasConfig } from "./config-schema";
import { logger } from "../../lib/logger";

class ConfigLoader {
  private cached: AtlasConfig | null = null;

  /**
   * Load and validate the full configuration from the environment.
   * Result is cached — subsequent calls return the same object.
   */
  load(): AtlasConfig {
    if (this.cached) return this.cached;

    const raw = {
      server: {
        port: process.env.PORT,
        host: process.env.HOST,
        nodeEnv: process.env.NODE_ENV,
        logLevel: process.env.LOG_LEVEL,
      },
      database: {
        url: process.env.DATABASE_URL,
        poolMin: process.env.DB_POOL_MIN,
        poolMax: process.env.DB_POOL_MAX,
        sslEnabled: process.env.DB_SSL_ENABLED,
      },
      storage: {
        provider: process.env.STORAGE_PROVIDER,
        uploadsDir: process.env.UPLOADS_DIR,
        maxFileSizeBytes: process.env.MAX_FILE_SIZE_BYTES,
        allowedExtensions: process.env.ALLOWED_EXTENSIONS,
      },
      security: {
        sessionSecret: process.env.SESSION_SECRET,
        jwtSecret: process.env.JWT_SECRET,
        corsOrigins: process.env.CORS_ORIGINS,
        rateLimitWindowMs: process.env.RATE_LIMIT_WINDOW_MS,
        rateLimitMaxRequests: process.env.RATE_LIMIT_MAX_REQUESTS,
        uploadRateLimitMax: process.env.UPLOAD_RATE_LIMIT_MAX,
      },
      platform: {
        name: process.env.PLATFORM_NAME,
        version: process.env.PLATFORM_VERSION,
        environment: process.env.PLATFORM_ENV,
        maintenanceMode: process.env.MAINTENANCE_MODE,
      },
    };

    const result = AtlasConfigSchema.safeParse(raw);

    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join(", ");
      logger.error({ issues }, "Configuration validation failed");
      throw new Error(`Invalid configuration: ${issues}`);
    }

    this.cached = result.data;
    return this.cached;
  }

  /**
   * Reload configuration from environment (clears the cache).
   * Useful in tests or when environment is mutated at runtime.
   */
  reload(): AtlasConfig {
    this.cached = null;
    return this.load();
  }

  /**
   * Check whether configuration is already loaded.
   */
  isLoaded(): boolean {
    return this.cached !== null;
  }
}

/** Singleton config loader */
export const configLoader = new ConfigLoader();
