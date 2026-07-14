import type { WorkflowStatus } from "./types";

// ============================================================
// WorkflowState — State Pattern
// Encodes legal transitions between workflow statuses.
// ============================================================

// Legal transitions: from → Set<to>
const TRANSITIONS: Record<WorkflowStatus, Set<WorkflowStatus>> = {
  draft:     new Set(["pending", "cancelled"]),
  pending:   new Set(["running", "cancelled"]),
  running:   new Set(["waiting", "paused", "completed", "failed", "cancelled", "retrying"]),
  waiting:   new Set(["running", "paused", "cancelled", "failed"]),
  paused:    new Set(["running", "cancelled"]),
  retrying:  new Set(["running", "failed", "cancelled"]),
  completed: new Set(),
  failed:    new Set(["retrying", "cancelled"]),
  cancelled: new Set(),
};

export const WorkflowState = {
  /** Returns true if the transition from → to is legal. */
  canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
    return TRANSITIONS[from]?.has(to) ?? false;
  },

  /** Throws if the transition is illegal. */
  assertTransition(from: WorkflowStatus, to: WorkflowStatus): void {
    if (!WorkflowState.canTransition(from, to)) {
      throw new Error(`WorkflowState: illegal transition "${from}" → "${to}"`);
    }
  },

  /** Returns all legal next states from the given status. */
  nextStates(from: WorkflowStatus): WorkflowStatus[] {
    return Array.from(TRANSITIONS[from] ?? []);
  },

  /** True if the status is terminal (no further transitions). */
  isTerminal(status: WorkflowStatus): boolean {
    const nexts = TRANSITIONS[status];
    return !nexts || nexts.size === 0;
  },

  /** True if the workflow is currently active (running or waiting). */
  isActive(status: WorkflowStatus): boolean {
    return status === "running" || status === "waiting" || status === "retrying";
  },
};
