/**
 * Atlas OS — Dependency Injection Container
 *
 * Typed DI container supporting:
 *   - Singleton   — one instance for the application lifetime
 *   - Transient   — new instance on every resolve
 *   - Scoped      — one instance per logical scope (e.g. per-request)
 *   - Value       — pre-built instance registered directly
 *   - Lazy        — deferred resolution via a Lazy<T> wrapper
 *   - Factory     — named factory functions callable on demand
 *
 * Usage:
 *   container.bindSingleton(TOKENS.ProjectService, () => new ProjectService(...));
 *   const svc = container.resolve<ProjectService>(TOKENS.ProjectService);
 *   const lazy = container.resolveLazy<ProjectService>(TOKENS.ProjectService);
 *   lazy.value; // resolved on first access
 */

// ─── Types ────────────────────────────────────────────────────────────────────

type Factory<T> = () => T;

export type BindingLifetime = "singleton" | "transient" | "scoped";

interface Binding<T> {
  factory: Factory<T>;
  lifetime: BindingLifetime;
  /** Cached instance (singleton and scoped-in-scope) */
  instance?: T;
}

// ─── Lazy Wrapper ─────────────────────────────────────────────────────────────

/**
 * Lazy<T> defers resolution until `.value` is first accessed.
 */
export class Lazy<T> {
  private resolved = false;
  private _value?: T;

  constructor(private readonly resolver: () => T) {}

  get value(): T {
    if (!this.resolved) {
      this._value = this.resolver();
      this.resolved = true;
    }
    return this._value as T;
  }

  get isResolved(): boolean {
    return this.resolved;
  }
}

// ─── Scope ────────────────────────────────────────────────────────────────────

/**
 * A Scope holds per-scope singleton instances.
 * Create one per-request and dispose it when the request ends.
 */
export class Scope {
  private readonly instances = new Map<string | symbol, unknown>();

  get<T>(token: string | symbol): T | undefined {
    return this.instances.get(token) as T | undefined;
  }

  set<T>(token: string | symbol, value: T): void {
    this.instances.set(token, value);
  }

  dispose(): void {
    this.instances.clear();
  }
}

// ─── DIContainer ─────────────────────────────────────────────────────────────

class DIContainer {
  private readonly bindings = new Map<string | symbol, Binding<unknown>>();
  private readonly factories = new Map<string, Factory<unknown>>();

  // ─── Binding ───────────────────────────────────────────────────────────────

  /**
   * Register a singleton — factory called once; same instance returned forever.
   */
  bindSingleton<T>(token: string | symbol, factory: Factory<T>): void {
    this.bindings.set(token, {
      factory: factory as Factory<unknown>,
      lifetime: "singleton",
    });
  }

  /**
   * Register a transient — factory called on every resolve.
   */
  bindTransient<T>(token: string | symbol, factory: Factory<T>): void {
    this.bindings.set(token, {
      factory: factory as Factory<unknown>,
      lifetime: "transient",
    });
  }

  /**
   * Register a scoped — factory called once per Scope.
   * When resolved without a scope, falls back to transient behavior.
   */
  bindScoped<T>(token: string | symbol, factory: Factory<T>): void {
    this.bindings.set(token, {
      factory: factory as Factory<unknown>,
      lifetime: "scoped",
    });
  }

  /**
   * Register a pre-built instance as a singleton.
   */
  bindValue<T>(token: string | symbol, value: T): void {
    this.bindings.set(token, {
      factory: () => value as unknown,
      lifetime: "singleton",
      instance: value as unknown,
    });
  }

  /**
   * Register a named factory function (not tied to a token).
   * Call it via createFactory(name).
   */
  bindFactory<T>(name: string, factory: Factory<T>): void {
    this.factories.set(name, factory as Factory<unknown>);
  }

  // ─── Resolution ───────────────────────────────────────────────────────────

  /**
   * Resolve a registered dependency. Throws if not registered.
   */
  resolve<T>(token: string | symbol, scope?: Scope): T {
    const binding = this.bindings.get(token);
    if (!binding) {
      throw new Error(
        `DIContainer: no binding found for token "${String(token)}". ` +
          `Did you call bind*() before resolve()?`,
      );
    }

    switch (binding.lifetime) {
      case "singleton":
        if (binding.instance === undefined) {
          binding.instance = binding.factory();
        }
        return binding.instance as T;

      case "scoped":
        if (scope) {
          let instance = scope.get<T>(token);
          if (instance === undefined) {
            instance = binding.factory() as T;
            scope.set(token, instance);
          }
          return instance;
        }
        // No scope provided — transient fallback
        return binding.factory() as T;

      case "transient":
      default:
        return binding.factory() as T;
    }
  }

  /**
   * Resolve a dependency wrapped in a Lazy<T>.
   * Resolution is deferred until `.value` is accessed.
   */
  resolveLazy<T>(token: string | symbol, scope?: Scope): Lazy<T> {
    return new Lazy<T>(() => this.resolve<T>(token, scope));
  }

  /**
   * Invoke a named factory function.
   */
  createFactory<T>(name: string): T {
    const factory = this.factories.get(name);
    if (!factory) {
      throw new Error(
        `DIContainer: no factory named "${name}". Register one with bindFactory().`,
      );
    }
    return factory() as T;
  }

  // ─── Diagnostics ──────────────────────────────────────────────────────────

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
   * List all registered tokens and their lifetimes (for diagnostics).
   */
  listBindings(): { token: string; lifetime: BindingLifetime }[] {
    return Array.from(this.bindings.entries()).map(([token, binding]) => ({
      token: String(token),
      lifetime: binding.lifetime,
    }));
  }

  /**
   * List all registered factory names.
   */
  listFactories(): string[] {
    return Array.from(this.factories.keys());
  }

  /**
   * Create a new Scope for per-request scoped resolution.
   */
  createScope(): Scope {
    return new Scope();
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
  // Core infrastructure
  EventBus: Symbol("EventBus"),
  PluginRegistry: Symbol("PluginRegistry"),
  PluginLoader: Symbol("PluginLoader"),
  EngineRegistry: Symbol("EngineRegistry"),
  HealthRegistry: Symbol("HealthRegistry"),
  JobQueue: Symbol("JobQueue"),
  JobScheduler: Symbol("JobScheduler"),
  ConfigLoader: Symbol("ConfigLoader"),
  ConfigRegistry: Symbol("ConfigRegistry"),
  EnvironmentManager: Symbol("EnvironmentManager"),
} as const;
