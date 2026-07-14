/**
 * Atlas OS — Configuration System Barrel
 */
export { configLoader } from "./config-loader";
export { configRegistry } from "./config-registry";
export { environmentManager } from "./environment-manager";
export type { EnvironmentProfile } from "./environment-manager";
export {
  AtlasConfigSchema,
  ServerConfigSchema,
  DatabaseConfigSchema,
  StorageConfigSchema,
  SecurityConfigSchema,
  PlatformConfigSchema,
} from "./config-schema";
export type {
  AtlasConfig,
  ServerConfig,
  DatabaseConfig,
  StorageConfig,
  SecurityConfig,
  PlatformConfig,
} from "./config-schema";
