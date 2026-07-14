import type { WorkflowContext } from "./types";

// ============================================================
// WorkflowContext helpers
// ============================================================

/** Create a fresh WorkflowContext with safe defaults. */
export function createWorkflowContext(overrides: Partial<WorkflowContext> = {}): WorkflowContext {
  return {
    metadata: {},
    variables: {},
    ...overrides,
  };
}

/** Merge additional variables into an existing context (immutable). */
export function mergeVariables(
  context: WorkflowContext,
  variables: Record<string, unknown>,
): WorkflowContext {
  return {
    ...context,
    variables: { ...context.variables, ...variables },
  };
}

/**
 * Evaluate a simple boolean expression against a WorkflowContext.
 *
 * Supported forms:
 *   "true" | "false"
 *   "variables.key === value"
 *   "variables.key !== value"
 *   "variables.key > value"   (numeric)
 *   "variables.key >= value"
 *   "variables.key < value"
 *   "variables.key <= value"
 *   "context.projectId"       (truthy check)
 *
 * This is intentionally minimal and safe — no eval().
 */
export function evaluateExpression(expression: string, context: WorkflowContext): boolean {
  const trimmed = expression.trim();

  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  // Binary operators
  const operators = ["===", "!==", ">=", "<=", ">", "<"];
  for (const op of operators) {
    const idx = trimmed.indexOf(op);
    if (idx === -1) continue;

    const lhsExpr = trimmed.slice(0, idx).trim();
    const rhsRaw = trimmed.slice(idx + op.length).trim();

    const lhsValue = resolvePath(lhsExpr, context);
    const rhsValue = parseValue(rhsRaw, context);

    switch (op) {
      case "===": return lhsValue === rhsValue;
      case "!==": return lhsValue !== rhsValue;
      case ">=":  return Number(lhsValue) >= Number(rhsValue);
      case "<=":  return Number(lhsValue) <= Number(rhsValue);
      case ">":   return Number(lhsValue) > Number(rhsValue);
      case "<":   return Number(lhsValue) < Number(rhsValue);
    }
  }

  // Truthy check: "variables.key" or "context.projectId"
  const value = resolvePath(trimmed, context);
  return !!value;
}

/** Resolve a dot-path like "variables.approved" against a WorkflowContext. */
function resolvePath(path: string, context: WorkflowContext): unknown {
  const parts = path.split(".");
  let current: unknown = context;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/** Parse an RHS value: string literals, booleans, numbers, or path lookups. */
function parseValue(raw: string, context: WorkflowContext): unknown {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (raw === "undefined") return undefined;

  // String literal
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1);
  }

  // Number
  const num = Number(raw);
  if (!isNaN(num)) return num;

  // Path lookup
  return resolvePath(raw, context);
}
