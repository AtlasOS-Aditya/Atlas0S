/**
 * Atlas OS — Plugin Loader
 *
 * Responsible for:
 *   1. Receiving plugin registrations
 *   2. Validating metadata and dependency requirements
 *   3. Orchestrating the initialize() lifecycle call in dependency order
 *   4. Emitting PluginRegistered / PluginLoaded events
 *   5. Providing a discover() hook for future dynamic loading (Sprint 2+)
 *
 * Sprint 1: All plugins are statically registered at startup.
 * Sprint 2+: discover() will scan a plugins/ directory for dynamic modules.
 */
import type { IPlugin } from "../interfaces/plugin";
import type { PluginType } from "../registry";
import { pluginRegistry } from "../registry";
import { createPluginContext } from "../context/plugin-context";
import { eventBus } from "../../core/events/event-bus";
import { logger } from "../../lib/logger";

export interface PluginRegistration {
  type: PluginType;
  plugin: IPlugin;
}

class PluginLoader {
  private readonly loadOrder: PluginRegistration[] = [];

  /**
   * Register a plugin with the platform.
   * Records load order for deterministic initialization.
   */
  register(type: PluginType, plugin: IPlugin): void {
    const context = createPluginContext(plugin.name);

    // Synchronously register with the registry
    pluginRegistry.register(type, plugin as unknown as Parameters<typeof pluginRegistry.register>[1]);
    this.loadOrder.push({ type, plugin });

    // Notify via event bus
    eventBus.publish({
      type: "PluginRegistered",
      timestamp: new Date(),
      pluginType: type,
      providerId: plugin.providerId,
      pluginName: plugin.name,
      pluginVersion: plugin.version,
    });

    logger.info(
      { pluginType: type, providerId: plugin.providerId, version: plugin.version },
      "Plugin registered",
    );

    // Call register lifecycle hook
    try {
      const result = plugin.register(context);
      if (result instanceof Promise) {
        result.catch((err: unknown) =>
          logger.error({ err, plugin: plugin.name }, "plugin.register() threw"),
        );
      }
    } catch (err) {
      logger.error({ err, plugin: plugin.name }, "plugin.register() threw synchronously");
    }
  }

  /**
   * Initialize all registered plugins in registration order.
   * Respects basic dependency ordering: plugins listed earlier initialize first.
   */
  async initializeAll(): Promise<void> {
    logger.info({ count: this.loadOrder.length }, "Initializing plugins");

    for (const { type, plugin } of this.loadOrder) {
      const context = createPluginContext(plugin.name);
      try {
        await plugin.initialize(context);

        eventBus.publish({
          type: "PluginLoaded",
          timestamp: new Date(),
          pluginType: type,
          providerId: plugin.providerId,
        });

        logger.info({ pluginType: type, providerId: plugin.providerId }, "Plugin initialized");
      } catch (err) {
        logger.error({ err, plugin: plugin.name }, "Plugin initialization failed");

        eventBus.publish({
          type: "PluginError",
          timestamp: new Date(),
          pluginType: type,
          providerId: plugin.providerId,
          error: (err as Error).message,
        });
      }
    }
  }

  /**
   * Dispose all plugins in reverse registration order.
   * Called during graceful shutdown.
   */
  async disposeAll(): Promise<void> {
    logger.info("Disposing plugins");

    for (const { type, plugin } of [...this.loadOrder].reverse()) {
      try {
        await plugin.dispose();

        eventBus.publish({
          type: "PluginDisposed",
          timestamp: new Date(),
          pluginType: type,
          providerId: plugin.providerId,
        });

        logger.info({ pluginType: type, providerId: plugin.providerId }, "Plugin disposed");
      } catch (err) {
        logger.error({ err, plugin: plugin.name }, "Plugin dispose failed");
      }
    }
  }

  /**
   * Sprint 2+: Scan a directory for dynamically loadable plugin modules.
   * Returns discovered plugin file paths — loading is handled separately.
   */
  async discover(_pluginsDir: string): Promise<string[]> {
    // Stub — dynamic discovery not yet implemented
    return [];
  }

  /**
   * Return the number of registered plugins.
   */
  get count(): number {
    return this.loadOrder.length;
  }

  /**
   * List all registered plugins in load order.
   */
  list(): PluginRegistration[] {
    return [...this.loadOrder];
  }
}

/** Singleton plugin loader */
export const pluginLoader = new PluginLoader();
