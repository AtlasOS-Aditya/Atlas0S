/**
 * Atlas OS — Application Event Bus
 *
 * Enterprise-grade typed pub/sub event bus with:
 *   - Priority queuing per event type (critical > high > normal > low)
 *   - Async publishing (publishAsync returns a Promise when all handlers resolve)
 *   - Sync fire-and-forget publishing (publish — errors logged and swallowed)
 *   - once() subscriptions (auto-removed after first invocation)
 *   - Structured error handling per handler
 *   - Listener count diagnostics
 *
 * Usage:
 *   eventBus.subscribe("ProjectCreated", (e) => ..., { priority: "high" });
 *   eventBus.publish({ type: "ProjectCreated", timestamp: new Date(), ... });
 *   await eventBus.publishAsync({ type: "ProjectCreated", ... });
 *   eventBus.unsubscribe("ProjectCreated", handler);
 *   eventBus.once("PluginLoaded", handler);
 */
import type { AtlasEvent, AtlasEventMap, AtlasEventType } from "./events";
import { logger } from "../../lib/logger";

// ─── Types ────────────────────────────────────────────────────────────────────

export type EventPriority = "low" | "normal" | "high" | "critical";

const PRIORITY_ORDER: Record<EventPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export interface SubscribeOptions {
  /** Handlers with higher priority are called first. Default: "normal" */
  priority?: EventPriority;
}

type Handler<T extends AtlasEvent> = (event: T) => void | Promise<void>;

interface HandlerEntry<T extends AtlasEvent = AtlasEvent> {
  handler: Handler<T>;
  priority: EventPriority;
}

// ─── EventBus ────────────────────────────────────────────────────────────────

class EventBus {
  private readonly handlers = new Map<string, HandlerEntry[]>();
  private readonly onceHandlers = new Map<string, HandlerEntry[]>();

  // ─── Subscribe ─────────────────────────────────────────────────────────────

  /**
   * Subscribe to events of a given type.
   * Higher-priority handlers are invoked first.
   * Returns an unsubscribe function for easy cleanup.
   */
  subscribe<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
    options: SubscribeOptions = {},
  ): () => void {
    const entry: HandlerEntry = {
      handler: handler as Handler<AtlasEvent>,
      priority: options.priority ?? "normal",
    };

    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type)!.push(entry);
    this.sortHandlers(this.handlers.get(type)!);

    return () => this.unsubscribe(type, handler);
  }

  /**
   * Subscribe to a single occurrence of an event type.
   * The handler is automatically removed after first invocation.
   */
  once<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
    options: SubscribeOptions = {},
  ): void {
    const entry: HandlerEntry = {
      handler: handler as Handler<AtlasEvent>,
      priority: options.priority ?? "normal",
    };
    if (!this.onceHandlers.has(type)) this.onceHandlers.set(type, []);
    this.onceHandlers.get(type)!.push(entry);
    this.sortHandlers(this.onceHandlers.get(type)!);
  }

  /**
   * Remove a specific handler for an event type.
   */
  unsubscribe<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
  ): void {
    this.removeHandler(this.handlers, type, handler as Handler<AtlasEvent>);
    this.removeHandler(this.onceHandlers, type, handler as Handler<AtlasEvent>);
  }

  /**
   * Remove all handlers for an event type (or all events if omitted).
   */
  removeAllListeners(type?: AtlasEventType): void {
    if (type) {
      this.handlers.delete(type);
      this.onceHandlers.delete(type);
    } else {
      this.handlers.clear();
      this.onceHandlers.clear();
    }
  }

  // ─── Publish (fire-and-forget) ─────────────────────────────────────────────

  /**
   * Publish an event. Handlers are invoked in priority order.
   * Async handlers are started but not awaited — errors are logged and swallowed.
   */
  publish<K extends AtlasEventType>(event: AtlasEventMap[K]): void {
    const type = event.type as K;

    for (const entry of this.handlers.get(type) ?? []) {
      this.invoke(entry.handler, event, type);
    }

    const once = this.onceHandlers.get(type);
    if (once?.length) {
      for (const entry of once) {
        this.invoke(entry.handler, event, type);
      }
      this.onceHandlers.delete(type);
    }
  }

  // ─── Publish Async ────────────────────────────────────────────────────────

  /**
   * Publish an event and await all handlers.
   * Handlers are called in priority order (sequentially within same priority).
   * Errors in any handler are logged but do NOT prevent other handlers from running.
   * Resolves when all handlers have settled.
   */
  async publishAsync<K extends AtlasEventType>(event: AtlasEventMap[K]): Promise<void> {
    const type = event.type as K;
    const entries = this.handlers.get(type) ?? [];

    for (const entry of entries) {
      await this.invokeAsync(entry.handler, event, type);
    }

    const once = this.onceHandlers.get(type);
    if (once?.length) {
      for (const entry of once) {
        await this.invokeAsync(entry.handler, event, type);
      }
      this.onceHandlers.delete(type);
    }
  }

  // ─── Diagnostics ──────────────────────────────────────────────────────────

  /**
   * Returns the number of active subscribers for a given event type.
   */
  listenerCount(type: AtlasEventType): number {
    return (
      (this.handlers.get(type)?.length ?? 0) +
      (this.onceHandlers.get(type)?.length ?? 0)
    );
  }

  /**
   * List all event types that have at least one subscriber.
   */
  activeEventTypes(): string[] {
    const types = new Set([
      ...this.handlers.keys(),
      ...this.onceHandlers.keys(),
    ]);
    return Array.from(types).filter((t) => this.listenerCount(t as AtlasEventType) > 0);
  }

  // ─── Internal ─────────────────────────────────────────────────────────────

  private invoke(
    handler: Handler<AtlasEvent>,
    event: AtlasEvent,
    type: string,
  ): void {
    try {
      const result = handler(event);
      if (result instanceof Promise) {
        result.catch((err: unknown) => {
          logger.error({ err, eventType: type }, "Async event handler threw");
        });
      }
    } catch (err) {
      logger.error({ err, eventType: type }, "Sync event handler threw");
    }
  }

  private async invokeAsync(
    handler: Handler<AtlasEvent>,
    event: AtlasEvent,
    type: string,
  ): Promise<void> {
    try {
      await handler(event);
    } catch (err) {
      logger.error({ err, eventType: type }, "Event handler threw during publishAsync");
    }
  }

  private sortHandlers(entries: HandlerEntry[]): void {
    entries.sort((a, b) => PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority]);
  }

  private removeHandler(
    map: Map<string, HandlerEntry[]>,
    type: string,
    handler: Handler<AtlasEvent>,
  ): void {
    const entries = map.get(type);
    if (!entries) return;
    const idx = entries.findIndex((e) => e.handler === handler);
    if (idx !== -1) entries.splice(idx, 1);
  }
}

/** Singleton event bus — import this across the application */
export const eventBus = new EventBus();
