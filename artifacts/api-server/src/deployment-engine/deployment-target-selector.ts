/**
 * Deployment Target Selector
 *
 * Pure deterministic rule engine — no API calls, no DB access, no side effects.
 *
 * Maps repository metadata fields from DeploymentPayloadInput to concrete
 * provider decisions for the frontend, backend, and database layers.
 *
 * Rules:
 *   - Signals are read from DeploymentPayloadInput (populated by the frontend
 *     payload generator from StructuredDeploymentPlan / repository analysis).
 *   - Values of "UNKNOWN" or empty strings are treated as absent.
 *   - Each layer produces a TargetDecision (provider + reason + confidence)
 *     or null when no layer is detected.
 *   - confidence: "high"   — clear signal, well-known mapping
 *                 "medium" — secondary signal or partial match
 *                 "low"    — generic fallback, provider may auto-detect
 *
 * Integration point:
 *   Called by DeploymentOrchestrator immediately before provider payload
 *   consumption (between signal extraction and deployer.deploy() calls).
 */
import type { DeploymentPayloadInput, DeploymentTargetResult, TargetDecision } from "./types";

// ─── Vercel framework slugs ───────────────────────────────────────────────────
// Maps framework display names (as produced by the intelligence engine) to
// the slug accepted by Vercel's POST /v9/projects API. Unknown values are
// omitted (Vercel will auto-detect from the repository).

const VERCEL_FRAMEWORK_SLUGS: Record<string, string> = {
  "next.js":          "nextjs",
  "nextjs":           "nextjs",
  "next":             "nextjs",
  "remix":            "remix",
  "gatsby":           "gatsby",
  "nuxt":             "nuxtjs",
  "nuxt.js":          "nuxtjs",
  "nuxtjs":           "nuxtjs",
  "astro":            "astro",
  "svelte":           "svelte",
  "sveltekit":        "sveltekit",
  "svelte kit":       "sveltekit",
  "vue":              "vue",
  "vite":             "vite",
  "react":            "create-react-app",
  "create-react-app": "create-react-app",
  "angular":          "angular",
  "preact":           "preact",
  "ember":            "ember",
  "hydrogen":         "hydrogen",
  "solidstart":       "solidstart",
  "solid":            "solidstart",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Normalise a payload field: trim, lowercase, return undefined if sentinel. */
function signal(v: string | undefined): string | undefined {
  if (!v) return undefined;
  const t = v.trim();
  if (t === "" || t === "UNKNOWN" || t === "DETECTED" || t === "N/A" || t === "none") return undefined;
  return t;
}

/** Case-insensitive substring match against a list of patterns. */
function matchesAny(value: string, patterns: string[]): boolean {
  const lower = value.toLowerCase();
  return patterns.some((p) => lower.includes(p.toLowerCase()));
}

// ─── Selector ─────────────────────────────────────────────────────────────────

export class DeploymentTargetSelector {
  // ── Public API ──────────────────────────────────────────────────────────────

  select(payload: DeploymentPayloadInput): DeploymentTargetResult {
    const frontend = this.selectFrontend(payload);
    const backend  = this.selectBackend(payload);
    const database = this.selectDatabase(payload);

    const parts = [
      frontend  ? `frontend→${frontend.provider}`  : null,
      backend   ? `backend→${backend.provider}`    : null,
      database  ? `database→${database.provider}`  : null,
    ].filter(Boolean);

    return {
      frontend,
      backend,
      database,
      selectionSummary: parts.length > 0 ? parts.join(", ") : "no targets selected",
    };
  }

  /**
   * Map a framework display name to the Vercel API slug.
   * Returns undefined when the framework is unknown or has no slug mapping
   * (Vercel will auto-detect from the repository in that case).
   */
  getVercelFrameworkSlug(frameworkDisplayName: string): string | undefined {
    return VERCEL_FRAMEWORK_SLUGS[frameworkDisplayName.toLowerCase().trim()];
  }

  // ── Frontend ────────────────────────────────────────────────────────────────

  private selectFrontend(p: DeploymentPayloadInput): TargetDecision | null {
    const fw         = signal(p.frontend.framework);
    const buildCmd   = signal(p.frontend.buildCommand);
    const outDir     = signal(p.frontend.outputDirectory);
    const projectType = signal(p.project.type);

    // Pure API project with no frontend signals → skip
    if (projectType === "api" && !fw && !buildCmd) return null;

    // ── Framework-specific rules (high confidence) ──────────────────────────

    if (fw && matchesAny(fw, ["next.js", "nextjs", "next"])) {
      return {
        provider: "Vercel",
        reason: "Next.js is built and maintained by Vercel; ISR, edge functions, and serverless routes work natively",
        confidence: "high",
        frameworkSlug: "nextjs",
      };
    }

    if (fw && matchesAny(fw, ["remix"])) {
      return {
        provider: "Vercel",
        reason: "Remix Vite preset is first-class on Vercel with full edge-runtime and streaming SSR support",
        confidence: "high",
        frameworkSlug: "remix",
      };
    }

    if (fw && matchesAny(fw, ["nuxt"])) {
      return {
        provider: "Vercel",
        reason: "Vercel supports the Nuxt Nitro server preset natively; serverless functions and SSR are zero-config",
        confidence: "high",
        frameworkSlug: "nuxtjs",
      };
    }

    if (fw && matchesAny(fw, ["gatsby"])) {
      return {
        provider: "Netlify",
        reason: "Netlify provides the official Gatsby adapter with native image CDN and incremental builds via their plugin ecosystem",
        confidence: "high",
        frameworkSlug: "gatsby",
      };
    }

    if (fw && matchesAny(fw, ["astro"])) {
      return {
        provider: "Netlify",
        reason: "Netlify ships an official Astro adapter supporting hybrid SSR + static output; zero-config islands architecture",
        confidence: "medium",
        frameworkSlug: "astro",
      };
    }

    if (fw && matchesAny(fw, ["sveltekit", "svelte kit"])) {
      return {
        provider: "Vercel",
        reason: "SvelteKit has a first-party Vercel adapter; serverless functions and edge deployment are zero-config",
        confidence: "high",
        frameworkSlug: "sveltekit",
      };
    }

    // ── Static SPA frameworks (high confidence) ──────────────────────────────

    const staticFrameworks = ["react", "vue", "angular", "svelte", "preact", "solid", "vite", "ember"];
    if (fw && matchesAny(fw, staticFrameworks)) {
      const slug = VERCEL_FRAMEWORK_SLUGS[fw.toLowerCase()] ?? undefined;
      return {
        provider: "Vercel",
        reason: `${fw} produces a static bundle; Vercel's global CDN delivers optimal time-to-first-byte with instant cache invalidation`,
        confidence: "high",
        frameworkSlug: slug,
      };
    }

    // ── Secondary signals (medium confidence) ────────────────────────────────

    // Explicit static output with no server runtime → "Static Export" via Vercel CDN
    if (outDir && buildCmd && !signal(p.backend.startCommand) && !signal(p.backend.runtime)) {
      return {
        provider: "Vercel",
        reason: "Static build output detected (output directory set, no backend runtime); Vercel CDN serves pre-built assets",
        confidence: "medium",
        serviceType: "static",
      };
    }

    // ── Fallback — build command present, framework unknown (low confidence) ──

    if (buildCmd) {
      return {
        provider: "Vercel",
        reason: "Build command detected; Vercel auto-detects framework from repository structure and serves static or serverless output",
        confidence: "low",
      };
    }

    return null;
  }

  // ── Backend ─────────────────────────────────────────────────────────────────

  private selectBackend(p: DeploymentPayloadInput): TargetDecision | null {
    const runtime    = signal(p.backend.runtime);
    const framework  = signal(p.backend.framework);
    const startCmd   = signal(p.backend.startCommand);
    const projectType = signal(p.project.type);

    // Frontend-only project with no backend signals → skip
    if (projectType === "web-app" && !runtime && !startCmd && !framework) return null;

    // ── Runtime-specific rules (high confidence) ────────────────────────────

    if (runtime && matchesAny(runtime, ["node.js", "node", "nodejs"])) {
      return {
        provider: "Render",
        reason: "Render natively supports Node.js with a managed build environment, autoscaling, and a generous free tier",
        confidence: "high",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["bun"])) {
      return {
        provider: "Render",
        reason: "Render supports Bun via a custom start command with the managed Node.js build environment",
        confidence: "medium",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["python"])) {
      return {
        provider: "Render",
        reason: "Render natively supports Python with pip/Poetry install; WSGI and ASGI servers (Gunicorn, Uvicorn) work out of the box",
        confidence: "high",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["go", "golang"])) {
      return {
        provider: "Railway",
        reason: "Railway's Nixpacks builder compiles Go without a Dockerfile; better compiled-language support than Render's free tier",
        confidence: "medium",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["rust"])) {
      return {
        provider: "Railway",
        reason: "Railway Nixpacks handles Rust compilation natively; Render's free tier build timeout is too short for most Rust crates",
        confidence: "medium",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["deno"])) {
      return {
        provider: "Render",
        reason: "Render supports Deno via a custom start command; no managed Deno runtime but Docker deployment is straightforward",
        confidence: "medium",
        serviceType: "web_service",
      };
    }

    if (runtime && matchesAny(runtime, ["java", "kotlin", "spring"])) {
      return {
        provider: "Render",
        reason: "Render supports JVM-based services via Docker or managed Java environment",
        confidence: "medium",
        serviceType: "web_service",
      };
    }

    // ── Framework signals without explicit runtime (medium confidence) ────────

    if (framework) {
      const pyFrameworks = ["fastapi", "django", "flask", "uvicorn", "gunicorn", "starlette", "tornado"];
      if (matchesAny(framework, pyFrameworks)) {
        return {
          provider: "Render",
          reason: `Python web framework (${framework}) detected; Render Python web service with pip/Poetry install`,
          confidence: "medium",
          serviceType: "web_service",
        };
      }

      const nodeFrameworks = ["express", "fastify", "nestjs", "nest", "koa", "hapi", "feathers", "loopback", "adonis"];
      if (matchesAny(framework, nodeFrameworks)) {
        return {
          provider: "Render",
          reason: `Node.js web framework (${framework}) detected; Render Node.js web service with managed build`,
          confidence: "medium",
          serviceType: "web_service",
        };
      }
    }

    // ── Fallback — start command present, runtime unknown (low confidence) ────

    if (startCmd) {
      return {
        provider: "Render",
        reason: "Start command present; defaulting to Render web service — vercel/railway may be more appropriate depending on runtime",
        confidence: "low",
        serviceType: "web_service",
      };
    }

    return null;
  }

  // ── Database ─────────────────────────────────────────────────────────────────

  private selectDatabase(p: DeploymentPayloadInput): TargetDecision | null {
    const provider = signal(p.database.provider);
    const orm      = signal(p.database.orm);

    // ── Provider-explicit rules (high confidence) ────────────────────────────

    if (provider) {
      if (matchesAny(provider, ["postgresql", "postgres", "neon", "supabase"])) {
        return {
          provider: "Neon",
          reason: "Neon serverless PostgreSQL: instant branching, connection pooling, and a generous free tier that scales to zero",
          confidence: "high",
        };
      }

      if (matchesAny(provider, ["mysql", "planetscale", "mariadb"])) {
        return {
          provider: "PlanetScale",
          reason: "PlanetScale MySQL-compatible database with schema branching, non-blocking DDL, and a free hobby tier",
          confidence: "high",
        };
      }

      if (matchesAny(provider, ["mongodb", "mongo"])) {
        return {
          provider: "MongoDB Atlas",
          reason: "MongoDB Atlas managed cluster with a free M0 tier; Atlas Vector Search and App Services are available on the same cluster",
          confidence: "high",
        };
      }

      if (matchesAny(provider, ["redis", "upstash", "valkey"])) {
        return {
          provider: "Upstash",
          reason: "Upstash serverless Redis with per-request pricing, global replication, and a free tier — ideal for caching and queues",
          confidence: "high",
        };
      }

      if (matchesAny(provider, ["sqlite", "libsql", "turso"])) {
        if (matchesAny(provider, ["turso", "libsql"])) {
          return {
            provider: "Turso",
            reason: "Turso (libSQL) is the optimal cloud target for SQLite-based apps; edge-native with branching and multi-region replication",
            confidence: "high",
          };
        }
        return {
          provider: "none",
          reason: "SQLite is a local file database; no cloud migration target recommended without migrating to a client-server DB or libSQL/Turso",
          confidence: "high",
        };
      }

      if (matchesAny(provider, ["cockroachdb", "cockroach"])) {
        return {
          provider: "CockroachDB",
          reason: "CockroachDB is PostgreSQL-compatible with distributed ACID transactions; free serverless tier available",
          confidence: "high",
        };
      }
    }

    // ── ORM-inferred rules (low confidence — ORM → likely DB type) ────────────

    if (orm) {
      const pgOrms = ["prisma", "drizzle", "typeorm", "sequelize", "knex", "pg", "postgres.js"];
      if (matchesAny(orm, pgOrms)) {
        return {
          provider: "Neon",
          reason: `${orm} is most commonly used with PostgreSQL; Neon is the recommended free-tier serverless PostgreSQL target`,
          confidence: "low",
        };
      }

      if (matchesAny(orm, ["mongoose", "mongoosejs"])) {
        return {
          provider: "MongoDB Atlas",
          reason: "Mongoose is the standard MongoDB ODM; MongoDB Atlas free tier is the natural cloud target",
          confidence: "low",
        };
      }
    }

    return null;
  }
}

export const deploymentTargetSelector = new DeploymentTargetSelector();
