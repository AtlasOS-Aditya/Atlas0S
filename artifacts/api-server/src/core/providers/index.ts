/**
 * Atlas OS — Provider SDK
 *
 * Barrel export for all provider interfaces and shared types.
 * Import from "@workspace/api-server/core/providers" or from this barrel
 * within the api-server package.
 */

export type { IProvider, ProviderMetadata, ProviderHealth, ProviderConfig, ProviderCategory } from "./types";
export type { IHostingProvider, HostingDeployment, HostingDeployOptions } from "./hosting-provider";
export type { IDatabaseProvider, DatabaseInstance, DatabaseProvisionOptions } from "./database-provider";
export type { IStorageProvider, StorageObject, UploadOptions } from "./storage-provider";
export type { IGitProvider, GitRepository, GitCommit } from "./git-provider";
export type { IAIProvider, ChatMessage, CompletionOptions, CompletionResult } from "./ai-provider";
export type { IAuthProvider, AuthUser, AuthContext } from "./auth-provider";
export type { INotificationProvider, NotificationPayload, NotificationResult } from "./notification-provider";
export type { ICloudProvider, CloudResource, CloudProvisionOptions, CloudCostEstimate } from "./cloud-provider";
export type { IFrameworkProvider, FrameworkInfo } from "./framework-provider";
