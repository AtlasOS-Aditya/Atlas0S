/**
 * AI Provider Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

const AI_RULES: Array<{ name: string; deps: string[] }> = [
  { name: "OpenAI",    deps: ["openai","@openai/sdk"] },
  { name: "Gemini",    deps: ["@google/generative-ai","@google-cloud/vertexai"] },
  { name: "Claude",    deps: ["@anthropic-ai/sdk"] },
  { name: "Groq",      deps: ["groq-sdk","groq"] },
  { name: "OpenRouter",deps: ["openrouter"] },
  { name: "Ollama",    deps: ["ollama"] },
  { name: "DeepSeek",  deps: ["deepseek"] },
  { name: "Replicate", deps: ["replicate"] },
  { name: "Together AI",deps: ["together-ai","@togetherai/sdk"] },
  { name: "Cohere",    deps: ["cohere-ai","cohere"] },
  { name: "AI SDK",    deps: ["ai","@ai-sdk/openai","@ai-sdk/anthropic","@ai-sdk/google"] },
];

export function detectAiProviders(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of AI_RULES) {
    if (seen.has(rule.name)) continue;
    for (const dep of rule.deps) {
      if (ctx.allDependencyNames.has(dep)) {
        detected.push({ name: rule.name, confidence: "high", evidence: `dep:${dep}` });
        seen.add(rule.name);
        break;
      }
    }
  }

  return detected;
}
