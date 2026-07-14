/**
 * Atlas OS — Plugin Metadata
 *
 * Describes a plugin's identity, capabilities, and requirements.
 * Every plugin must expose a `metadata` property of this type.
 */
export interface PluginDependency {
  /** Provider ID of the required plugin */
  providerId: string;
  /** Minimum required version (semver) */
  minVersion?: string;
  /** Whether the dependency is optional */
  optional?: boolean;
}

export interface PluginCapability {
  /** Short identifier for this capability, e.g. "upload", "stream", "batch" */
  id: string;
  /** Human-readable description */
  description: string;
}

export interface PluginMetadata {
  /** Unique identifier, e.g. "local-storage", "s3-storage", "openai-provider" */
  id: string;
  /** Display name */
  name: string;
  /** Semantic version string */
  version: string;
  /** Short description shown in admin UIs */
  description: string;
  /** Plugin author or organization */
  author?: string;
  /** Optional URL to documentation or source */
  homepage?: string;
  /** Plugin category — maps to PluginType in the registry */
  category: string;
  /** Capabilities this plugin provides */
  capabilities?: PluginCapability[];
  /** Other plugins this one depends on */
  dependencies?: PluginDependency[];
  /** Configuration keys this plugin reads from the environment */
  requiredConfig?: string[];
  /** Optional config keys (non-fatal if absent) */
  optionalConfig?: string[];
  /** Tags for discovery and filtering */
  tags?: string[];
}
