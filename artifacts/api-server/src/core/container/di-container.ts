/**
 * Atlas OS — Dependency Injection Container
 *
 * Lightweight typed DI container. Services are registered under a token
 * (string or symbol) and resolved on demand. Supports singleton and factory
 * bindings.
 *
 * Usage:
 *   container.bindSingleton("projectService", () => new ProjectService(...));
 *   const svc = container.resolve<ProjectService>("projectService");
 */

type Factory<T> = () => T;

interface Binding<T> {
  factory: Factory<T>;
  singleton: boolean;
  instance?: T;
}

class DIContainer {
  private readonly bindings = new Map<string | symbol, Binding<unknown>>();

  /**
   * Register a singleton — the factory is called once; the same instance
   * is returned for all subsequent resolves.
   */
  bindSingleton<T>(token: string | symbol, factory: Factory<T>): void {
    this.bindings.set(token, { factory: factory as Factory<unknown>, singleton: true });
  }

  /**
   * Register a transient — the factory is called on every resolve.
   */
  bindTransient<T>(token: string | symbol, factory: Factory<T>): void {
    this.bindings.set(token, { factory: factory as Factory<unknown>, singleton: false });
  }

  /**
   * Register a pre-built instance as a singleton.
   */
  bindValue<T>(token: string | symbol, value: T): void {
    this.bindings.set(token, {
      factory: () => value as unknown,
      singleton: true,
      instance: value as unknown,
    });
  }

  /**
   * Resolve a registered dependency. Throws if not registered.
   */
  resolve<T>(token: string | symbol): T {
    const binding = this.bindings.get(token);
    if (!binding) {
      throw new Error(`DIContainer: no binding found for token "${String(token)}"`);
    }

    if (binding.singleton) {
      if (!("instance" in binding) || binding.instance === undefined) {
        binding.instance = binding.factory();
      }
      return binding.instance as T;
    }

    return binding.factory() as T;
  }

  /**
   * Returns true if a token has been registered.
   */
  has(token: string | symbol): boolean {
    return this.bindings.has(token);
  }

  /**
   * Remove a binding (and its cached instance if singleton).
   */
  unbind(token: string | symbol): void {
    this.bindings.delete(token);
  }

  /**
   * List all registered tokens (for diagnostics).
   */
  listTokens(): string[] {
    return Array.from(this.bindings.keys()).map(String);
  }
}

/** Singleton DI container — import this across the application */
export const container = new DIContainer();

/**
 * Well-known DI tokens for Atlas OS core services.
 * Using symbols prevents accidental name collisions.
 */
export const TOKENS = {
  // Services
  ProjectService: Symbol("ProjectService"),
  UploadService: Symbol("UploadService"),
  DashboardService: Symbol("DashboardService"),
  // Repositories
  ProjectRepository: Symbol("ProjectRepository"),
  ProjectHistoryRepository: Symbol("ProjectHistoryRepository"),
  ProjectFilesRepository: Symbol("ProjectFilesRepository"),
  SystemSettingsRepository: Symbol("SystemSettingsRepository"),
  // Core
  EventBus: Symbol("EventBus"),
  PluginRegistry: Symbol("PluginRegistry"),
} as const;
