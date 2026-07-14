/**
 * Atlas OS — Notification Provider Interface
 *
 * Abstracts notification delivery channels.
 * Sprint 2+ implementations: Email (SendGrid, Resend), Slack, webhook.
 */
import type { IProvider } from "./types";

export interface NotificationPayload {
  to: string | string[];
  subject?: string;
  body: string;
  html?: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationResult {
  notificationId: string;
  status: "sent" | "queued" | "failed";
  sentAt: Date;
}

export interface INotificationProvider extends IProvider {
  /** Send a notification immediately */
  send(payload: NotificationPayload): Promise<NotificationResult>;

  /** Queue a notification for async delivery */
  queue(payload: NotificationPayload): Promise<{ jobId: string }>;

  /** Get the delivery status of a previously sent notification */
  getStatus(notificationId: string): Promise<NotificationResult>;
}
