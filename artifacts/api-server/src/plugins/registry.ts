/**
 * Atlas OS — Plugin Registry
 *
 * Central dependency injection container for all Atlas OS plugins.
 * The core platform never depends on a specific provider implementation.
 * Each plugin is independently discoverable and replaceable.
 *
 * Lifecycle support: the registry tracks plugin status and delegates
 * health checks. Full lifecycle orchestration is handled by PluginLoader.
 *
 * Usage:
 *   pluginRegistry.register("storage", localStoragePlugin);
 *   const storage = pluginRegistry.get<IStorageProviderPlugin>("storage");
 */
import type { IFrameworkPlugin } from "./interfaces/framework-plugin";
import type { IDeploymentProviderPlugin } from "./interfaces/deployment-provider-plugin";
import type { IAIProviderPlugin } from "./interfaces/ai-provider-plugin";
import type { IAuthProviderPlugin } from "./interfaces/auth-provider-plugin";
import type { IStorageProviderPlugin } from "./interfaces/storage-provider-plugin";
import type { IGitProviderPlugin } from "./interfaces/git-provider-plugin";
import type { IMonitoringPlugin } from "./interfaces/monitoring-plugin";
import type { IDatabaseProviderPlugin } from "./interfaces/database-provider-plugin";
import type { IProjectAnalyzerPlugin } from "./interfaces/project-analyzer-plugin";
import type { IHostingProviderPlugin } from "./interfaces/hosting-provider-plugin";
import type { PluginStatus } from "./interfaces/plugin";

export type PluginType =
  | "framework"
  | "deployment"
  | "ai"
  | "auth"
  | "storage"
  | "git"
  | "monitoring"
  | "database"
  | "analyzer"
  | "hosting";

export type PluginInstance =
  | IFrameworkPlugin
  | IDeploymentProviderPlugin
  | IAIProviderPlugin
  | IAuthProviderPlugin
  | IStorageProviderPlugin
  | IGitProviderPlugin
  | IMonitoringPlugin
  | IDatabaseProviderPlugin
  | IProjectAnalyzerPlugin
  | IHostingProviderPlugin;

interface PluginEntry {
  plugin: PluginInstance;
  status: PluginStatus;
  registeredAt: Date;
}

class PluginRegistry {
  private readonly entries = new Map<string, PluginEntry>();

  private key(type: PluginType, providerId: string): string {
    return `${type}:${providerId}`;
  }

  private resolveProviderId(plugin: PluginInstance): string {
    return "providerId" in plugin ? (plugin.providerId as string) : plugin.name;
  }

  /**
   * Register a plugin under a given type key.
   * Multiple plugins of the same type are supported via providerId suffix.
   */
  register(type: PluginType, plugin: PluginInstance): void {
    const providerId = this.resolveProviderId(plugin);
    const k = this.key(type, providerId);
    this.entries.set(k, {
      plugin,
      status: "registered",
      registeredAt: new Date(),
    });
  }

  /**
   * Mark a plugin's status (used by PluginLoader during lifecycle transitions).
   */
  setStatus(type: PluginType, providerId: string, status: PluginStatus): void {
    const entry = this.entries.get(this.key(type, providerId));
    if (entry) entry.status = status;
  }

  /**
   * Get a plugin's current lifecycle status.
   */
  getStatus(type: PluginType, providerId: string): PluginStatus | null {
    return this.entries.get(this.key(type, providerId))?.status ?? null;
  }

  /**
   * Retrieve a plugin by type and optional providerId.
   * Returns null if not registered — callers must handle gracefully.
   */
  get<T extends PluginInstance>(type: PluginType, providerId?: string): T | null {
    if (providerId) {
      return (this.entries.get(this.key(type, providerId))?.plugin as T) ?? null;
    }
    // Return first registered plugin of that type
    for (const [k, entry] of this.entries) {
      if (k.startsWith(`${type}:`)) return entry.plugin as T;
    }
    return null;
  }

  /** List all registered plugins of a given type */
  list(type: PluginType): PluginInstance[] {
    return Array.from(this.entries.entries())
      .filter(([k]) => k.startsWith(`${type}:`))
      .map(([, e]) => e.plugin);
  }

  /** Check if any plugin of a type is registered */
  has(type: PluginType, providerId?: string): boolean {
    return this.get(type, providerId) !== null;
  }

  /** Remove a plugin */
  unregister(type: PluginType, providerId: string): void {
    this.entries.delete(this.key(type, providerId));
  }

  /** List all registered plugin keys with their status (for diagnostics) */
  listAll(): { key: string; status: PluginStatus; registeredAt: Date }[] {
    return Array.from(this.entries.entries()).map(([k, e]) => ({
      key: k,
      status: e.status,
      registeredAt: e.registeredAt,
    }));
  }
}

/** Singleton plugin registry — import this across the application */
export const pluginRegistry = new PluginRegistry();
