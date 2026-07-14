/**
 * Atlas OS — Engine Registry
 *
 * Central registry for all platform engines. Engines are registered at
 * startup and resolved by type. Sprint 2+ populates this with concrete
 * implementations; Sprint 1 leaves it empty.
 *
 * Usage (Sprint 2+):
 *   engineRegistry.register("project", new ProjectEngineImpl(...));
 *   const engine = engineRegistry.get<IProjectEngine>("project");
 */
import type { IProjectEngine } from "./interfaces/project-engine";
import type { IAnalysisEngine } from "./interfaces/analysis-engine";
import type { IDeploymentEngine } from "./interfaces/deployment-engine";
import type { IAIEngine } from "./interfaces/ai-engine";
import type { ICloudEngine } from "./interfaces/cloud-engine";
import type { IMonitoringEngine } from "./interfaces/monitoring-engine";
import type { IAuthenticationEngine } from "./interfaces/authentication-engine";
import type { IStorageEngine } from "./interfaces/storage-engine";
import type { IFrameworkEngine } from "./interfaces/framework-engine";
import type { IEnvironmentEngine } from "./interfaces/environment-engine";
import type { INotificationEngine } from "./interfaces/notification-engine";
import type { IDatabaseEngine } from "./interfaces/database-engine";

export type EngineType =
  | "project"
  | "analysis"
  | "deployment"
  | "ai"
  | "cloud"
  | "monitoring"
  | "authentication"
  | "storage"
  | "framework"
  | "environment"
  | "notification"
  | "database";

export type EngineInstance =
  | IProjectEngine
  | IAnalysisEngine
  | IDeploymentEngine
  | IAIEngine
  | ICloudEngine
  | IMonitoringEngine
  | IAuthenticationEngine
  | IStorageEngine
  | IFrameworkEngine
  | IEnvironmentEngine
  | INotificationEngine
  | IDatabaseEngine;

class EngineRegistry {
  private readonly engines = new Map<EngineType, EngineInstance>();

  /**
   * Register a concrete engine implementation.
   * Overwrites any existing registration of the same type.
   */
  register<T extends EngineInstance>(type: EngineType, engine: T): void {
    this.engines.set(type, engine);
  }

  /**
   * Resolve an engine by type. Returns null if not yet registered.
   * Callers must handle null — engines are optional until Sprint 2.
   */
  get<T extends EngineInstance>(type: EngineType): T | null {
    return (this.engines.get(type) as T) ?? null;
  }

  /**
   * Returns true if an engine of the given type is registered.
   */
  has(type: EngineType): boolean {
    return this.engines.has(type);
  }

  /**
   * List all registered engine types.
   */
  registeredTypes(): EngineType[] {
    return Array.from(this.engines.keys());
  }

  /**
   * Unregister an engine (useful in tests).
   */
  unregister(type: EngineType): void {
    this.engines.delete(type);
  }
}

/** Singleton engine registry */
export const engineRegistry = new EngineRegistry();
