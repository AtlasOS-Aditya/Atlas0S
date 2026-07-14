/**
 * Atlas OS — Application Event Bus
 *
 * Strongly typed publish/subscribe event bus. Subscribers register against
 * specific event types and are never coupled to publishers. Adding new event
 * types or subscribers requires no changes to existing code.
 *
 * Usage:
 *   eventBus.subscribe("ProjectCreated", (e) => console.log(e.projectId));
 *   eventBus.publish({ type: "ProjectCreated", timestamp: new Date(), ... });
 *   eventBus.unsubscribe("ProjectCreated", handler);
 *   eventBus.once("PluginLoaded", handler);
 */
import type { AtlasEvent, AtlasEventMap, AtlasEventType } from "./events";
import { logger } from "../../lib/logger";

type Handler<T extends AtlasEvent> = (event: T) => void | Promise<void>;

class EventBus {
  private readonly handlers = new Map<string, Set<Handler<AtlasEvent>>>();
  private readonly onceHandlers = new Map<string, Set<Handler<AtlasEvent>>>();

  /**
   * Subscribe to events of a given type.
   * The handler is called every time the event is published.
   */
  subscribe<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
  ): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler as Handler<AtlasEvent>);

    // Return unsubscribe function
    return () => this.unsubscribe(type, handler);
  }

  /**
   * Subscribe to a single occurrence of an event type.
   * The handler is automatically removed after first invocation.
   */
  once<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
  ): void {
    if (!this.onceHandlers.has(type)) {
      this.onceHandlers.set(type, new Set());
    }
    this.onceHandlers.get(type)!.add(handler as Handler<AtlasEvent>);
  }

  /**
   * Remove a specific handler for an event type.
   */
  unsubscribe<K extends AtlasEventType>(
    type: K,
    handler: Handler<AtlasEventMap[K]>,
  ): void {
    this.handlers.get(type)?.delete(handler as Handler<AtlasEvent>);
    this.onceHandlers.get(type)?.delete(handler as Handler<AtlasEvent>);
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

  /**
   * Publish an event. All subscribed handlers are invoked asynchronously
   * without blocking the caller. Errors in handlers are logged and swallowed.
   */
  publish<K extends AtlasEventType>(event: AtlasEventMap[K]): void {
    const type = event.type as K;

    const handlers = this.handlers.get(type);
    if (handlers) {
      for (const handler of handlers) {
        this.invoke(handler, event, type);
      }
    }

    const once = this.onceHandlers.get(type);
    if (once) {
      for (const handler of once) {
        this.invoke(handler, event, type);
      }
      this.onceHandlers.delete(type);
    }
  }

  /**
   * Returns the number of active subscribers for a given event type.
   */
  listenerCount(type: AtlasEventType): number {
    return (
      (this.handlers.get(type)?.size ?? 0) +
      (this.onceHandlers.get(type)?.size ?? 0)
    );
  }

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
}

/** Singleton event bus — import this across the application */
export const eventBus = new EventBus();
