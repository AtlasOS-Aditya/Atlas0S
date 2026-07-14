/**
 * Atlas OS — Base Plugin Interface
 *
 * Every plugin in the system must implement IPlugin. Domain-specific
 * interfaces (IStorageProviderPlugin, IAIProviderPlugin, etc.) extend this.
 *
 * Lifecycle:
 *   register()      — called when the plugin is added to the registry
 *   initialize()    — called once at startup; acquire resources, open connections
 *   health()        — called periodically; return current health status
 *   version_()      — return the plugin's semantic version string
 *   dependencies()  — declare other plugins this plugin requires
 *   dispose()       — called at shutdown; release resources, close connections
 */
import type { PluginMetadata } from "../metadata/plugin-metadata";
import type { PluginContext } from "../context/plugin-context";

export type PluginStatus =
  | "registered"
  | "initializing"
  | "ready"
  | "degraded"
  | "disposed"
  | "error";

export interface PluginHealthResult {
  status: "healthy" | "degraded" | "unhealthy";
  message?: string;
  details?: Record<string, unknown>;
  checkedAt: Date;
}

export interface PluginDependencyRef {
  /** Plugin type, e.g. "storage" */
  type: string;
  /** Specific providerId if required, or undefined for any */
  providerId?: string;
  /** Whether this dependency is mandatory */
  required: boolean;
}

export interface IPlugin {
  /** Human-readable name of the plugin */
  readonly name: string;

  /** Semantic version string, e.g. "1.0.0" */
  readonly version: string;

  /** Unique provider identifier used as the registry key */
  readonly providerId: string;

  /** Declarative metadata describing this plugin */
  readonly metadata: PluginMetadata;

  /**
   * Called immediately after registration.
   * Lightweight — no I/O, no side effects.
   */
  register(context: PluginContext): void | Promise<void>;

  /**
   * Called once at application startup after all plugins are registered.
   * Acquire resources, validate configuration, open connections.
   */
  initialize(context: PluginContext): void | Promise<void>;

  /**
   * Return the plugin's current health status.
   * Called by the monitoring subsystem on a schedule.
   */
  health(): Promise<PluginHealthResult>;

  /**
   * Return the plugin's semantic version string.
   */
  version_(): string;

  /**
   * Declare plugin dependencies.
   * The PluginLoader uses this to validate the dependency graph at startup.
   */
  dependencies(): PluginDependencyRef[];

  /**
   * Called at application shutdown.
   * Release resources, flush buffers, close connections.
   */
  dispose(): void | Promise<void>;
}
