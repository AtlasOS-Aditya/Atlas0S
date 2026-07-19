/**
 * Framework Detector
 * Detects frontend/backend/meta frameworks from file paths and dependencies.
 */
import type { DetectedItem, DetectionContext } from "../types";

interface FrameworkRule {
  name: string;
  /** File paths that, if present, indicate this framework */
  files?: string[];
  /** Dependency names that indicate this framework */
  deps?: string[];
  confidence: "high" | "medium" | "low";
}

const FRAMEWORK_RULES: FrameworkRule[] = [
  // Meta-frameworks (check before bare react/vue)
  { name: "Next.js",      files: ["next.config.js","next.config.ts","next.config.mjs"], deps: ["next"],       confidence: "high" },
  { name: "Nuxt",         files: ["nuxt.config.js","nuxt.config.ts","nuxt.config.mjs"],deps: ["nuxt","nuxt3"],confidence: "high" },
  { name: "Astro",        files: ["astro.config.js","astro.config.ts","astro.config.mjs"],deps: ["astro"],    confidence: "high" },
  { name: "Remix",        files: ["remix.config.js","remix.config.ts"],                deps: ["@remix-run/react","@remix-run/node"], confidence: "high" },
  { name: "SvelteKit",    files: ["svelte.config.js","svelte.config.ts"],              deps: ["@sveltejs/kit"],confidence: "high" },
  // Build tools (check before bare UI frameworks so vite.config.ts doesn't
  // falsely trigger Vue — Vite is used by React, Vue, Svelte, Solid, and more)
  { name: "Vite",         files: ["vite.config.ts","vite.config.js"],                  deps: ["vite"],        confidence: "high" },
  // UI frameworks
  { name: "React",        deps: ["react","react-dom"],                                                        confidence: "high" },
  // Vue uses vue.config.js (Vue CLI) or the "vue" dep — NOT vite.config.ts, which
  // is also used by React+Vite and many other frameworks (BUG-001 fix)
  { name: "Vue",          deps: ["vue","@vue/core"],                                   files: ["vue.config.js"], confidence: "medium" },
  { name: "Angular",      files: ["angular.json"],                                    deps: ["@angular/core"], confidence: "high" },
  { name: "Svelte",       deps: ["svelte"],                                                                   confidence: "high" },
  // Backend frameworks
  { name: "NestJS",       deps: ["@nestjs/core","@nestjs/common"],                                            confidence: "high" },
  { name: "Fastify",      deps: ["fastify"],                                                                  confidence: "high" },
  { name: "Hono",         deps: ["hono"],                                                                     confidence: "high" },
  { name: "Express",      deps: ["express"],                                                                  confidence: "high" },
  // Python
  { name: "FastAPI",      deps: ["fastapi"],                                           files: ["main.py"],   confidence: "medium" },
  { name: "Flask",        deps: ["flask"],                                                                     confidence: "high" },
  { name: "Django",       deps: ["django"],                                             files: ["manage.py"], confidence: "high" },
  // Other
  { name: "Laravel",      files: ["artisan","composer.json"],                                                 confidence: "medium" },
  { name: "Spring Boot",  files: ["pom.xml","build.gradle"],                                                  confidence: "medium" },
  { name: "ASP.NET",      files: ["*.csproj","*.sln"],                                                        confidence: "medium" },
  { name: "Ruby on Rails",files: ["Gemfile","config/routes.rb"],                                             confidence: "high" },
  { name: "Flutter Web",  deps: ["flutter"],                                           files: ["pubspec.yaml"],confidence: "high" },
  { name: "Electron",     deps: ["electron"],                                                                 confidence: "high" },
  // Build/orchestration
  { name: "Docker",       files: ["Dockerfile","Dockerfile.prod","Dockerfile.dev"],                           confidence: "high" },
  { name: "Docker Compose",files: ["docker-compose.yml","docker-compose.yaml"],                              confidence: "high" },
  { name: "Nx",           files: ["nx.json","workspace.json"],                         deps: ["nx","@nx/workspace"], confidence: "high" },
  { name: "TurboRepo",    files: ["turbo.json"],                                        deps: ["turbo"],      confidence: "high" },
  { name: "pnpm Workspace",files: ["pnpm-workspace.yaml"],                                                   confidence: "high" },
];

export function detectFrameworks(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of FRAMEWORK_RULES) {
    if (seen.has(rule.name)) continue;

    // File-based detection
    for (const pattern of rule.files ?? []) {
      const found = pattern.startsWith("*")
        ? [...ctx.fileNames].some(n => n.endsWith(pattern.slice(1)))
        : ctx.fileNames.has(pattern) || [...ctx.filePaths].some(p => p.endsWith("/" + pattern));
      if (found) {
        detected.push({ name: rule.name, confidence: rule.confidence, evidence: pattern });
        seen.add(rule.name);
        break;
      }
    }

    if (seen.has(rule.name)) continue;

    // Dependency-based detection
    for (const dep of rule.deps ?? []) {
      if (ctx.allDependencyNames.has(dep)) {
        detected.push({ name: rule.name, confidence: rule.confidence, evidence: `dep:${dep}` });
        seen.add(rule.name);
        break;
      }
    }
  }

  return detected;
}
