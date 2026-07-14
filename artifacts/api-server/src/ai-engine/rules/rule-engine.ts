/**
 * RuleEngine — evaluates a set of Rule objects against an AIContext.
 *
 * Design:
 * - Rules are pure data structures; the engine is the only evaluator.
 * - Conditions use dot-path field resolution against the AIContext.
 * - Confidence is the weighted average of matched rule contributions.
 * - Strategy Pattern: rule sets are injected, not hard-coded.
 */
import type { AIContext, Rule, RuleCondition, RuleMatch, RuleEngineResult, DecisionType } from "../types";

// ─── Field resolver ────────────────────────────────────────────────────────────

function resolvePath(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((cur, key) => {
    if (cur !== null && cur !== undefined && typeof cur === "object") {
      return (cur as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

// ─── Condition evaluator ───────────────────────────────────────────────────────

function evaluateCondition(ctx: AIContext, condition: RuleCondition): boolean {
  const fieldValue = resolvePath(ctx, condition.field);

  switch (condition.operator) {
    case "exists": return fieldValue !== null && fieldValue !== undefined && fieldValue !== "";
    case "not_exists": return fieldValue === null || fieldValue === undefined || fieldValue === "";
    case "equals": return fieldValue === condition.value;
    case "not_equals": return fieldValue !== condition.value;
    case "greater_than": return typeof fieldValue === "number" && fieldValue > (condition.value as number);
    case "less_than": return typeof fieldValue === "number" && fieldValue < (condition.value as number);
    case "contains":
      if (Array.isArray(fieldValue)) {
        return fieldValue.some(item =>
          typeof item === "string"
            ? item.toLowerCase().includes(String(condition.value).toLowerCase())
            : JSON.stringify(item).toLowerCase().includes(String(condition.value).toLowerCase())
        );
      }
      return typeof fieldValue === "string" && fieldValue.toLowerCase().includes(String(condition.value).toLowerCase());
    case "not_contains":
      if (Array.isArray(fieldValue)) {
        return !fieldValue.some(item =>
          typeof item === "string"
            ? item.toLowerCase().includes(String(condition.value).toLowerCase())
            : JSON.stringify(item).toLowerCase().includes(String(condition.value).toLowerCase())
        );
      }
      return typeof fieldValue === "string" && !fieldValue.toLowerCase().includes(String(condition.value).toLowerCase());
    case "in":
      return Array.isArray(condition.value) && (condition.value as unknown[]).includes(fieldValue);
    case "not_in":
      return Array.isArray(condition.value) && !(condition.value as unknown[]).includes(fieldValue);
    default:
      return false;
  }
}

// ─── Rule Engine ──────────────────────────────────────────────────────────────

export class RuleEngine {
  /**
   * Evaluate all rules for a given decision type against an AIContext.
   * Returns a structured result with per-rule matches and aggregate confidence.
   */
  evaluate(ctx: AIContext, rules: Rule[], decisionType: DecisionType): RuleEngineResult {
    const typeRules = rules.filter(r => r.decisionType === decisionType);
    if (typeRules.length === 0) {
      return { decisionType, matchedRules: [], totalRules: 0, confidence: 0, signals: [] };
    }

    const matches: RuleMatch[] = typeRules.map(rule => this._evaluateRule(ctx, rule));

    const totalWeight = typeRules.reduce((sum, r) => sum + r.weight, 0);
    const weightedScore = matches.reduce((sum, m) => sum + m.contribution, 0);
    const confidence = totalWeight > 0 ? Math.min(1, weightedScore / totalWeight) : 0;

    const signals = matches.filter(m => m.matched).map(m => m.rule.name);

    return { decisionType, matchedRules: matches, totalRules: typeRules.length, confidence, signals };
  }

  private _evaluateRule(ctx: AIContext, rule: Rule): RuleMatch {
    const results = rule.conditions.map(c => evaluateCondition(ctx, c));
    const matched = rule.conditionMode === "all" ? results.every(Boolean) : results.some(Boolean);
    const matchedConditions = results.filter(Boolean).length;
    const contribution = matched ? rule.weight : 0;

    return { rule, matched, matchedConditions, totalConditions: rule.conditions.length, contribution };
  }
}

export const ruleEngine = new RuleEngine();
