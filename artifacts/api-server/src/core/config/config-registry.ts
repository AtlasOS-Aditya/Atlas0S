/**
 * Atlas OS — Configuration Registry
 *
 * Allows plugins and engines to register and retrieve their own
 * configuration namespaces. Core platform config flows through
 * configLoader; plugin-specific config flows through this registry.
 *
 * Usage:
 *   configRegistry.set("s3-plugin", { bucket: "my-bucket", region: "us-east-1" });
 *   const cfg = configRegistry.get<S3Config>("s3-plugin");
 */

class ConfigRegistry {
  private readonly store = new Map<string, unknown>();

  /**
   * Register a configuration namespace.
   * Overwrites any previous value for the same key.
   */
  set<T>(namespace: string, value: T): void {
    this.store.set(namespace, value);
  }

  /**
   * Retrieve a configuration value by namespace.
   * Returns null if the namespace has not been registered.
   */
  get<T>(namespace: string): T | null {
    return (this.store.get(namespace) as T) ?? null;
  }

  /**
   * Check if a namespace is registered.
   */
  has(namespace: string): boolean {
    return this.store.has(namespace);
  }

  /**
   * Remove a namespace (useful in tests).
   */
  delete(namespace: string): void {
    this.store.delete(namespace);
  }

  /**
   * List all registered namespaces.
   */
  namespaces(): string[] {
    return Array.from(this.store.keys());
  }
}

/** Singleton configuration registry */
export const configRegistry = new ConfigRegistry();
