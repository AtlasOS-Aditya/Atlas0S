/**
 * Atlas OS — Plugin Context
 *
 * Injected into plugins during register() and initialize().
 * Provides controlled access to platform services without tight coupling.
 *
 * Plugins must use the context to access shared infrastructure
 * rather than importing singletons directly.
 */
import { eventBus } from "../../core/events/event-bus";
import { logger as rootLogger } from "../../lib/logger";
import type { Logger } from "pino";

export interface PluginContextConfig {
  /** Current runtime environment */
  nodeEnv: string;
  /** Uploads directory path */
  uploadsDir: string;
  /** Optional platform display name */
  platformName?: string;
}

export interface PluginContext {
  /**
   * Scoped logger — log entries automatically include the plugin name.
   */
  readonly logger: Logger;

  /**
   * Application event bus — plugins may publish and subscribe to events.
   */
  readonly eventBus: typeof eventBus;

  /**
   * Platform configuration — read-only view of relevant env vars and settings.
   */
  readonly config: PluginContextConfig;
}

/**
 * Factory that creates a PluginContext for a specific plugin.
 */
export function createPluginContext(pluginName: string): PluginContext {
  return {
    logger: rootLogger.child({ plugin: pluginName }),
    eventBus,
    config: {
      nodeEnv: process.env["NODE_ENV"] ?? "development",
      uploadsDir: process.env["UPLOADS_DIR"] ?? "./uploads",
    },
  };
}
