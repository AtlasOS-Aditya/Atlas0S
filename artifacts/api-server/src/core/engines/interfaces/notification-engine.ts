/**
 * Atlas OS — Notification Engine Interface
 *
 * Orchestrates notification delivery across configured channels.
 * Sprint 2+ will implement with INotificationProvider backends.
 */

export interface NotificationChannel {
  id: string;
  type: "email" | "slack" | "webhook" | "sms";
  name: string;
  enabled: boolean;
}

export interface NotificationMessage {
  title: string;
  body: string;
  severity?: "info" | "warning" | "error" | "success";
  metadata?: Record<string, unknown>;
}

export interface NotificationEngineConfig {
  defaultChannel?: string;
  enabled: boolean;
}

export interface INotificationEngine {
  /** Initialize the notification engine */
  initialize(): Promise<void>;

  /** Shut down the engine gracefully */
  shutdown(): Promise<void>;

  /** Return the engine's current health */
  health(): Promise<{ status: "healthy" | "degraded" | "unhealthy"; message?: string }>;

  /** Return the active configuration */
  configuration(): NotificationEngineConfig;

  /** Sprint 2+: Send a notification to a specific channel or all channels */
  send(message: NotificationMessage, channelId?: string): Promise<void>;

  /** Sprint 2+: List all configured notification channels */
  listChannels(): Promise<NotificationChannel[]>;

  /** Sprint 2+: Check if a channel is configured and reachable */
  testChannel(channelId: string): Promise<boolean>;
}
