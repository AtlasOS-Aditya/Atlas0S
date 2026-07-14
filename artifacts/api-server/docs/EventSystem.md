# Atlas OS — Event System

> Sprint 2 — Enterprise Event Bus

## Overview

The Atlas OS event bus is a typed, priority-ordered, in-process publish/subscribe bus. It is the primary mechanism for loose coupling between services, plugins, and engines.

**Design principles:**
- Publishers never know who subscribes — decoupled by design
- All event types are statically defined and closed — no untyped string events
- Every event carries structured metadata (correlationId, source, version)
- Handlers never break the publisher — errors are caught and logged

---

## EventBus API

```typescript
import { eventBus } from "@/core/events/event-bus";

// Subscribe (permanent)
const unsubscribe = eventBus.subscribe("ProjectCreated", (e) => {
  console.log(e.projectId);
}, { priority: "high" });

// Subscribe (once)
eventBus.once("SystemStarted", (e) => {
  console.log(`Server up on port ${e.port}`);
});

// Publish (fire-and-forget)
eventBus.publish({
  type: "ProjectCreated",
  timestamp: new Date(),
  projectId: "123",
  projectName: "My Project",
  metadata: { correlationId: "req-abc", source: "project-service" },
});

// Publish (await all handlers)
await eventBus.publishAsync({ type: "ZipExtracted", ... });

// Unsubscribe
unsubscribe();

// Diagnostics
eventBus.listenerCount("ProjectCreated"); // number
eventBus.activeEventTypes();              // string[]
```

---

## Priority

Handlers are invoked in priority order within a single event type:
`critical → high → normal → low`

Default priority is `"normal"`. Use `"high"` for audit logging, `"critical"` for security controls.

```typescript
eventBus.subscribe("ZipUploaded", virusScanHandler, { priority: "critical" });
eventBus.subscribe("ZipUploaded", indexHandler,     { priority: "normal" });
// virusScanHandler always runs first
```

---

## Event Metadata

Every event can carry a `metadata` field:

```typescript
interface EventMetadata {
  correlationId?: string;  // Trace ID across services
  source?: string;         // "project-service", "upload-service", etc.
  version?: number;        // Schema version for forward compat
}
```

---

## Event Catalogue

### Project Events

| Event | Publisher | Payload |
|---|---|---|
| `ProjectCreated` | ProjectService | projectId, projectName |
| `ProjectUpdated` | ProjectService | projectId, projectName, changes |
| `ProjectDeleted` | ProjectService | projectId, projectName |
| `ProjectArchived` | ProjectService | projectId, projectName |
| `ProjectUnarchived` | ProjectService | projectId, projectName |

### Upload / ZIP Events

| Event | Publisher | Payload |
|---|---|---|
| `ZipUploaded` | UploadService | projectId, uploadId, originalFilename, sizeBytes |
| `ProjectUploaded` | UploadService | projectId, uploadId, originalFilename, sizeBytes |
| `ZipExtracted` | UploadService | projectId, uploadId, fileCount, folderCount, totalSizeBytes |

### Plugin Events

| Event | Publisher | Payload |
|---|---|---|
| `PluginRegistered` | PluginLoader | pluginType, providerId, pluginName, pluginVersion |
| `PluginLoaded` | PluginLoader | pluginType, providerId |
| `PluginDisposed` | PluginLoader | pluginType, providerId |
| `PluginFailed` | PluginLoader | pluginType, providerId, error |

### Pipeline Events (Sprint 2+)

| Event | Publisher | Payload |
|---|---|---|
| `AnalysisRequested` | ProjectEngine | projectId, requestedBy? |
| `DeploymentRequested` | DeploymentEngine | projectId, targetProvider, requestedBy? |

### System Events

| Event | Publisher | Payload |
|---|---|---|
| `SystemStarted` | index.ts | port |
| `SystemShuttingDown` | index.ts | — |

---

## Adding a New Event

1. Define the interface in `src/core/events/events.ts`
2. Add to `AtlasEventMap`
3. Publish in the relevant service/engine
4. Subscribe anywhere — no changes to existing code

```typescript
// 1. Define
export interface PaymentProcessedEvent extends AtlasEvent {
  readonly type: "PaymentProcessed";
  readonly orderId: string;
  readonly amountCents: number;
}

// 2. Add to map
export type AtlasEventMap = {
  ...
  PaymentProcessed: PaymentProcessedEvent;
};

// 3. Publish
eventBus.publish({ type: "PaymentProcessed", timestamp: new Date(), orderId: "o_123", amountCents: 2999 });

// 4. Subscribe (elsewhere, no changes needed)
eventBus.subscribe("PaymentProcessed", async (e) => { await sendReceipt(e.orderId); });
```
