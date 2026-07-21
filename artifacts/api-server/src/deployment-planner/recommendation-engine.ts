import { AIContext } from "../ai-engine/types";
import {
  ProviderRecommendation,
  ProviderRole,
  AlternativeProvider,
  AnswerMap,
} from "./types";

// ─── Static Provider Knowledge ────────────────────────────────────────────────

interface ProviderKnowledge {
  name: string;
  pros: string[];
  cons: string[];
  tradeOffs: string[];
  freeTier: boolean;
  baseMonthly: string;
}

const PROVIDER_KNOWLEDGE: Record<string, ProviderKnowledge> = {
  Vercel: {
    name: "Vercel",
    pros: [
      "Zero-config deployments from Git",
      "Global Edge Network with 100+ PoPs",
      "Excellent Next.js integration",
      "Automatic preview deployments",
      "Built-in analytics",
    ],
    cons: [
      "Function execution time limited on free tier (10s)",
      "Vendor lock-in risk for Next.js-specific features",
      "Egress costs can scale unexpectedly",
    ],
    tradeOffs: [
      "Best DX for Next.js but costlier than self-hosted at scale",
      "Edge functions have limited Node.js API surface",
    ],
    freeTier: true,
    baseMonthly: "$0–$20",
  },
  Netlify: {
    name: "Netlify",
    pros: [
      "Generous free tier (100GB bandwidth/month)",
      "Built-in form handling and auth",
      "Excellent static site support",
      "Easy branch deploys",
    ],
    cons: [
      "Function cold starts can be slow",
      "Less optimized for server-rendered apps",
      "Limited to 300 build minutes/month on free",
    ],
    tradeOffs: [
      "Great for static/JAMstack, less ideal for heavy SSR",
      "Build minutes can be a bottleneck for large teams",
    ],
    freeTier: true,
    baseMonthly: "$0–$19",
  },
  "Cloudflare Pages": {
    name: "Cloudflare Pages",
    pros: [
      "Unlimited bandwidth on free tier",
      "Global edge network (300+ cities)",
      "Unlimited deployments per day",
      "Workers integration for edge compute",
    ],
    cons: [
      "Workers have limited Node.js compatibility",
      "No native server-side rendering for complex apps",
      "Smaller ecosystem vs Vercel/Netlify",
    ],
    tradeOffs: [
      "Best for static sites and edge-rendered apps",
      "Workers runtime differs from standard Node.js",
    ],
    freeTier: true,
    baseMonthly: "$0",
  },
  Render: {
    name: "Render",
    pros: [
      "Native Docker support",
      "Persistent disks for stateful apps",
      "Free TLS and custom domains",
      "Auto-deploy from Git",
      "Supports any runtime",
    ],
    cons: [
      "Free tier services spin down after 15 minutes of inactivity",
      "Cold starts on free tier (30–60s)",
      "Limited build cache on free plan",
    ],
    tradeOffs: [
      "More flexible than Vercel but requires more configuration",
      "Better for general backends; less optimized for Next.js",
    ],
    freeTier: true,
    baseMonthly: "$0–$25",
  },
  Railway: {
    name: "Railway",
    pros: [
      "Fast deployments with smart caching",
      "First-class database support",
      "Usage-based pricing",
      "Private networking between services",
      "Good observability tools",
    ],
    cons: [
      "No free tier (only $5 trial credit)",
      "Can get expensive for high-traffic apps",
      "Limited regions compared to AWS",
    ],
    tradeOffs: [
      "Simpler ops than Kubernetes but less control than raw cloud",
      "Usage-based cost is unpredictable for spiky traffic",
    ],
    freeTier: false,
    baseMonthly: "$5–$40",
  },
  "Fly.io": {
    name: "Fly.io",
    pros: [
      "Runs full Docker containers at the edge",
      "Low latency with global anycast routing",
      "Persistent volumes",
      "SSH access to machines",
    ],
    cons: [
      "Steeper learning curve than Render/Railway",
      "CLI-first workflow may slow small teams",
      "Pricing can be opaque",
    ],
    tradeOffs: [
      "Maximum flexibility at the cost of more configuration",
      "Best for latency-sensitive workloads near users",
    ],
    freeTier: true,
    baseMonthly: "$0–$30",
  },
  Neon: {
    name: "Neon",
    pros: [
      "Serverless PostgreSQL with autoscaling",
      "Free tier with 0.5 GB storage",
      "Branching for dev/test workflows",
      "Compatible with any PostgreSQL client",
      "Scale-to-zero reduces costs",
    ],
    cons: [
      "Compute scales to zero (cold start ~500ms)",
      "No PostGIS on free tier",
      "Not ideal for high-write throughput workloads",
    ],
    tradeOffs: [
      "Excellent for serverless apps; less ideal for always-on high-QPS",
      "Branching feature is unique but adds workflow complexity",
    ],
    freeTier: true,
    baseMonthly: "$0–$19",
  },
  Supabase: {
    name: "Supabase",
    pros: [
      "PostgreSQL with built-in auth, storage, and realtime",
      "Generous free tier (500 MB DB, 1 GB storage)",
      "REST and GraphQL APIs auto-generated",
      "Dashboard for non-developers",
    ],
    cons: [
      "Free projects pause after 1 week of inactivity",
      "Limited connection pooling on free tier",
      "Bundling many services can reduce flexibility",
    ],
    tradeOffs: [
      "All-in-one is fast to start but harder to swap out individual parts",
      "Pausing on free tier can surprise teams with infrequent traffic",
    ],
    freeTier: true,
    baseMonthly: "$0–$25",
  },
  PlanetScale: {
    name: "PlanetScale",
    pros: [
      "Vitess-based MySQL with horizontal sharding",
      "Database branching like Git",
      "No connection limits with serverless driver",
      "Zero-downtime schema migrations",
    ],
    cons: [
      "MySQL only (no PostgreSQL)",
      "Foreign key constraints disabled by design",
      "Free tier sunset — hobby plan starts at $39/month",
    ],
    tradeOffs: [
      "Best for teams already on MySQL needing scale",
      "Missing FK support requires application-level integrity",
    ],
    freeTier: false,
    baseMonthly: "$39+",
  },
  "MongoDB Atlas": {
    name: "MongoDB Atlas",
    pros: [
      "Fully managed MongoDB with global clusters",
      "Free M0 tier (512 MB)",
      "Atlas Search built in",
      "Multi-cloud deployments",
    ],
    cons: [
      "Document model requires schema design discipline",
      "Complex aggregations can be harder to optimize",
      "Egress costs between cloud regions",
    ],
    tradeOffs: [
      "Document flexibility speeds iteration but can lead to data inconsistency",
      "Best for flexible schemas; relational queries get complex",
    ],
    freeTier: true,
    baseMonthly: "$0–$57",
  },
  Upstash: {
    name: "Upstash",
    pros: [
      "Serverless Redis and Kafka",
      "Pay-per-request pricing",
      "Global replication",
      "REST API alongside Redis protocol",
    ],
    cons: [
      "Not a replacement for full Redis — limits on data size",
      "Latency higher than in-region dedicated Redis",
      "Free tier capped at 10K commands/day",
    ],
    tradeOffs: [
      "Ideal for caching/sessions/rate-limiting at low cost",
      "High-volume workloads may need dedicated Redis",
    ],
    freeTier: true,
    baseMonthly: "$0–$10",
  },
  "Cloudflare R2": {
    name: "Cloudflare R2",
    pros: [
      "Zero egress fees",
      "S3-compatible API",
      "10 GB free storage per month",
      "Global distribution",
    ],
    cons: [
      "Smaller ecosystem than AWS S3",
      "No lifecycle rules on free tier",
      "Class A operations (writes) cost after 1M/month",
    ],
    tradeOffs: [
      "Best value for egress-heavy workloads",
      "Fewer integrations than S3 out of the box",
    ],
    freeTier: true,
    baseMonthly: "$0–$15",
  },
  "AWS S3": {
    name: "AWS S3",
    pros: [
      "Industry standard with massive ecosystem",
      "Extremely durable (11 nines)",
      "Lifecycle rules, versioning, replication",
      "Deep AWS integration",
    ],
    cons: [
      "Egress fees can be significant",
      "Complex IAM configuration",
      "No free tier after first 12 months",
    ],
    tradeOffs: [
      "Best ecosystem and durability but highest egress cost",
      "IAM complexity is a security risk if misconfigured",
    ],
    freeTier: false,
    baseMonthly: "$2–$30",
  },
  Clerk: {
    name: "Clerk",
    pros: [
      "Best-in-class DX with prebuilt UI components",
      "Free tier for 10K MAU",
      "Supports social, magic link, MFA out of the box",
      "Works with any JS framework",
      "Organization and team management built in",
    ],
    cons: [
      "Vendor lock-in if you use Clerk UI components heavily",
      "Pricing scales per MAU after free tier",
      "Self-hosting not available",
    ],
    tradeOffs: [
      "Fastest path to production auth; exit cost if you switch",
      "Per-MAU pricing works well until you hit scale",
    ],
    freeTier: true,
    baseMonthly: "$0–$25",
  },
  Auth0: {
    name: "Auth0",
    pros: [
      "Enterprise-grade with 25+ years of security track record",
      "Free tier 7,500 MAU",
      "SAML, LDAP, enterprise SSO",
      "Extensive rule/action customization",
    ],
    cons: [
      "Complex configuration for simple apps",
      "Pricing jumps sharply after free tier",
      "Cold starts on rules/actions",
    ],
    tradeOffs: [
      "Best for enterprise/compliance requirements",
      "Overkill for simple apps; Clerk/Supabase Auth simpler",
    ],
    freeTier: true,
    baseMonthly: "$0–$23",
  },
  OpenAI: {
    name: "OpenAI",
    pros: [
      "GPT-4o is the strongest general-purpose model",
      "Widest ecosystem of integrations and SDKs",
      "Function calling / tool use support",
      "Fine-tuning available",
    ],
    cons: [
      "API costs can scale quickly with usage",
      "No offline/edge capability",
      "Data sent to OpenAI servers",
    ],
    tradeOffs: [
      "Best capability but highest per-token cost",
      "Privacy considerations for sensitive data",
    ],
    freeTier: false,
    baseMonthly: "$5–$100+",
  },
  Anthropic: {
    name: "Anthropic",
    pros: [
      "Claude 3.5 excels at long context and reasoning",
      "Strong safety alignment",
      "200K token context window",
      "Competitive pricing",
    ],
    cons: [
      "Smaller ecosystem than OpenAI",
      "No fine-tuning currently",
      "API availability can lag OpenAI",
    ],
    tradeOffs: [
      "Better for long-document tasks; smaller community",
      "Claude is strong but fewer integrations ready-made",
    ],
    freeTier: false,
    baseMonthly: "$5–$80+",
  },
};

// ─── Recommendation Engine ────────────────────────────────────────────────────

export class RecommendationEngine {
  generate(ctx: AIContext, answers: AnswerMap): ProviderRecommendation[] {
    const recs: ProviderRecommendation[] = [];

    recs.push(this.buildFrontend(ctx, answers));
    recs.push(this.buildBackend(ctx, answers));

    const dbRec = this.buildDatabase(ctx, answers);
    if (dbRec) recs.push(dbRec);

    const storageRec = this.buildStorage(ctx, answers);
    if (storageRec) recs.push(storageRec);

    const authRec = this.buildAuthentication(ctx, answers);
    if (authRec) recs.push(authRec);

    const aiRec = this.buildAIProvider(ctx, answers);
    if (aiRec) recs.push(aiRec);

    return recs;
  }

  // ─── Frontend ───────────────────────────────────────────────────────────────

  private buildFrontend(ctx: AIContext, answers: AnswerMap): ProviderRecommendation {
    const fw = this.detectPrimaryFramework(ctx);
    const hostingAnswer = answers["hosting"];

    let name = "Vercel";
    let compat = 80;
    let confidence = 75;
    let reason = "Vercel is the most versatile frontend hosting platform with excellent defaults.";
    let buildTime = "5–10 minutes";
    let deployTime = "2–3 minutes";
    let alternatives: AlternativeProvider[] = [
      { name: "Netlify", reason: "Great alternative with generous free tier", estimatedMonthlyCost: "$0–$19" },
      { name: "Cloudflare Pages", reason: "Zero egress fees, ideal for static sites", estimatedMonthlyCost: "$0" },
    ];

    if (hostingAnswer) {
      name = hostingAnswer;
      compat = 85;
      confidence = 90;
      reason = `You selected ${hostingAnswer} as your hosting provider.`;
    } else if (fw === "nextjs") {
      name = "Vercel";
      compat = 95;
      confidence = 92;
      reason = "Vercel is built by the Next.js team and provides first-class support with zero configuration.";
      buildTime = "3–8 minutes";
      deployTime = "1–2 minutes";
    } else if (fw === "react" || fw === "vite") {
      name = "Netlify";
      compat = 90;
      confidence = 87;
      reason = "Netlify has excellent React SPA support with instant cache invalidation and atomic deploys.";
      alternatives = [
        { name: "Vercel", reason: "Also great for React with global CDN", estimatedMonthlyCost: "$0–$20" },
        { name: "Cloudflare Pages", reason: "Unlimited bandwidth, great for high traffic", estimatedMonthlyCost: "$0" },
      ];
    } else if (fw === "vue") {
      name = "Netlify";
      compat = 88;
      confidence = 85;
      reason = "Netlify has strong Vue.js support and is commonly used in the Vue ecosystem.";
    } else if (fw === "angular") {
      name = "Vercel";
      compat = 85;
      confidence = 82;
      reason = "Vercel supports Angular with automatic builds and preview deployments.";
    }

    const knowledge = PROVIDER_KNOWLEDGE[name] ?? PROVIDER_KNOWLEDGE["Vercel"]!;

    return {
      role: "frontend",
      providerName: name,
      reason,
      compatibilityScore: compat,
      confidenceScore: confidence,
      estimatedMonthlyCost: knowledge.baseMonthly,
      estimatedBuildTime: buildTime,
      estimatedDeploymentTime: deployTime,
      alternatives,
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── Backend ────────────────────────────────────────────────────────────────

  private buildBackend(ctx: AIContext, answers: AnswerMap): ProviderRecommendation {
    const lang = (ctx.languages[0]?.name ?? "").toLowerCase();
    const fw = this.detectPrimaryFramework(ctx);
    const hostingAnswer = answers["hosting"];

    let name = "Render";
    let compat = 82;
    let confidence = 78;
    let reason = "Render supports any runtime with automatic deploys from Git and free TLS.";
    let buildTime = "5–15 minutes";
    let deployTime = "3–5 minutes";
    let alternatives: AlternativeProvider[] = [
      { name: "Railway", reason: "Usage-based pricing with excellent DX", estimatedMonthlyCost: "$5–$40" },
      { name: "Fly.io", reason: "Docker-based with global edge presence", estimatedMonthlyCost: "$0–$30" },
    ];

    if (hostingAnswer) {
      name = hostingAnswer;
      compat = 85;
      confidence = 90;
      reason = `You selected ${hostingAnswer} as your hosting provider for backend services.`;
    } else if (fw === "nextjs") {
      name = "Vercel";
      compat = 95;
      confidence = 92;
      reason = "Next.js API routes and server components deploy seamlessly to Vercel's serverless infrastructure.";
      buildTime = "3–8 minutes";
      deployTime = "1–2 minutes";
      alternatives = [
        { name: "Render", reason: "Self-contained Node server alternative", estimatedMonthlyCost: "$0–$25" },
        { name: "Railway", reason: "Full-stack deployment with database included", estimatedMonthlyCost: "$5–$40" },
      ];
    } else if (lang.includes("python")) {
      name = "Railway";
      compat = 90;
      confidence = 87;
      reason = "Railway has excellent Python support with pip/poetry detection and fast cold starts.";
      alternatives = [
        { name: "Render", reason: "Also supports Python with Docker or native builds", estimatedMonthlyCost: "$0–$25" },
        { name: "Fly.io", reason: "Docker-based with low latency for Python APIs", estimatedMonthlyCost: "$0–$30" },
      ];
    } else if (lang.includes("go")) {
      name = "Fly.io";
      compat = 90;
      confidence = 87;
      reason = "Fly.io runs Go binaries in Docker containers close to users with minimal overhead.";
      alternatives = [
        { name: "Render", reason: "Supports Go with automatic detection", estimatedMonthlyCost: "$0–$25" },
        { name: "Railway", reason: "Simple Go deployments with usage billing", estimatedMonthlyCost: "$5–$40" },
      ];
    } else if (lang.includes("javascript") || lang.includes("typescript")) {
      name = "Render";
      compat = 90;
      confidence = 88;
      reason = "Render has native Node.js support with automatic npm/yarn/pnpm detection and zero-downtime deploys.";
    }

    const knowledge = PROVIDER_KNOWLEDGE[name] ?? PROVIDER_KNOWLEDGE["Render"]!;

    return {
      role: "backend",
      providerName: name,
      reason,
      compatibilityScore: compat,
      confidenceScore: confidence,
      estimatedMonthlyCost: knowledge.baseMonthly,
      estimatedBuildTime: buildTime,
      estimatedDeploymentTime: deployTime,
      alternatives,
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── Database ────────────────────────────────────────────────────────────────

  private buildDatabase(ctx: AIContext, answers: AnswerMap): ProviderRecommendation | null {
    const dbs = ctx.databases ?? [];
    const dbAnswer = answers["database"];

    if (!dbAnswer && dbs.length === 0) return null;

    const detectedDb = (dbs[0]?.name ?? "").toLowerCase();
    let name = "Neon";
    let compat = 88;
    let confidence = 80;
    let reason = "Neon is a serverless PostgreSQL provider with a generous free tier and branching support.";
    let alternatives: AlternativeProvider[] = [
      { name: "Supabase", reason: "PostgreSQL with built-in auth and storage", estimatedMonthlyCost: "$0–$25" },
      { name: "Railway", reason: "Managed PostgreSQL with usage billing", estimatedMonthlyCost: "$5–$40" },
    ];

    if (dbAnswer) {
      name = dbAnswer;
      compat = 85;
      confidence = 92;
      reason = `You selected ${dbAnswer} as your database provider.`;
      alternatives = [];
    } else if (detectedDb.includes("postgres") || detectedDb.includes("pg")) {
      name = "Neon";
      compat = 95;
      confidence = 92;
      reason = "Your project uses PostgreSQL. Neon is the best serverless PostgreSQL option with zero config.";
    } else if (detectedDb.includes("mysql")) {
      name = "PlanetScale";
      compat = 90;
      confidence = 87;
      reason = "Your project uses MySQL. PlanetScale provides managed MySQL with horizontal scaling.";
      alternatives = [
        { name: "Railway", reason: "Managed MySQL with usage-based billing", estimatedMonthlyCost: "$5–$40" },
        { name: "Render", reason: "Managed MySQL with persistent storage", estimatedMonthlyCost: "$7–$25" },
      ];
    } else if (detectedDb.includes("mongo")) {
      name = "MongoDB Atlas";
      compat = 95;
      confidence = 92;
      reason = "Your project uses MongoDB. Atlas is the official managed MongoDB service with a free tier.";
      alternatives = [
        { name: "Railway", reason: "Self-hosted MongoDB option", estimatedMonthlyCost: "$5–$40" },
      ];
    } else if (detectedDb.includes("redis")) {
      name = "Upstash";
      compat = 95;
      confidence = 92;
      reason = "Your project uses Redis. Upstash is serverless Redis with pay-per-request pricing.";
      alternatives = [
        { name: "Railway", reason: "Managed Redis with persistent storage", estimatedMonthlyCost: "$5–$40" },
      ];
    }

    const knowledge = PROVIDER_KNOWLEDGE[name] ?? PROVIDER_KNOWLEDGE["Neon"]!;

    return {
      role: "database",
      providerName: name,
      reason,
      compatibilityScore: compat,
      confidenceScore: confidence,
      estimatedMonthlyCost: knowledge.baseMonthly,
      estimatedBuildTime: "5 minutes",
      estimatedDeploymentTime: "2–5 minutes",
      alternatives,
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── Storage ─────────────────────────────────────────────────────────────────

  /** Cloud storage dep patterns that signal a project actually needs object storage hosting */
  private static readonly CLOUD_STORAGE_DEP_PATTERNS = [
    "@aws-sdk/client-s3", "aws-sdk", "@cloudflare/workers-types",
    "multer-s3", "@google-cloud/storage", "firebase-admin",
    "supabase", "@supabase/supabase-js",
  ];

  private buildStorage(ctx: AIContext, answers: AnswerMap): ProviderRecommendation | null {
    const storageAnswer = answers["storage"];
    // If the user explicitly chose a storage provider, honour it
    if (storageAnswer) {
      const knowledge = PROVIDER_KNOWLEDGE[storageAnswer] ?? PROVIDER_KNOWLEDGE["Cloudflare R2"]!;
      return {
        role: "storage",
        providerName: storageAnswer,
        reason: `You selected ${storageAnswer} as your storage provider.`,
        compatibilityScore: 85,
        confidenceScore: 92,
        estimatedMonthlyCost: knowledge.baseMonthly,
        estimatedBuildTime: "2 minutes",
        estimatedDeploymentTime: "1 minute",
        alternatives: [],
        pros: knowledge.pros,
        cons: knowledge.cons,
        tradeOffs: knowledge.tradeOffs,
      };
    }

    // Only recommend cloud storage when the project actually uses it
    const allDeps = [
      ...(ctx.dependencies?.production ?? []),
      ...(ctx.dependencies?.development ?? []),
    ];
    const needsCloudStorage = allDeps.some(d =>
      RecommendationEngine.CLOUD_STORAGE_DEP_PATTERNS.some(p =>
        (d.name ?? "").toLowerCase().includes(p.toLowerCase())
      )
    );

    if (!needsCloudStorage) return null;

    const knowledge = PROVIDER_KNOWLEDGE["Cloudflare R2"]!;
    return {
      role: "storage",
      providerName: "Cloudflare R2",
      reason:
        "Cloudflare R2 offers S3-compatible object storage with zero egress fees and 10 GB free tier — the best cost profile for most applications.",
      compatibilityScore: 90,
      confidenceScore: 88,
      estimatedMonthlyCost: "$0–$15",
      estimatedBuildTime: "2 minutes",
      estimatedDeploymentTime: "1 minute",
      alternatives: [
        { name: "AWS S3", reason: "Industry standard with deepest ecosystem", estimatedMonthlyCost: "$2–$30" },
        { name: "Supabase Storage", reason: "Integrated with Supabase auth and DB", estimatedMonthlyCost: "$0–$25" },
      ],
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── Authentication ──────────────────────────────────────────────────────────

  /** Clerk package prefixes — used to confirm the project has actually adopted Clerk */
  private static readonly CLERK_DEP_PATTERNS = [
    "@clerk/nextjs", "@clerk/react", "@clerk/clerk-sdk-node",
    "@clerk/backend", "@clerk/express",
  ];

  private buildAuthentication(ctx: AIContext, answers: AnswerMap): ProviderRecommendation | null {
    const authAnswer = answers["authentication"];
    const hasAuth = ctx.security?.hasAuthProvider ?? false;
    const providers: string[] = ctx.security?.authProviders ?? [];
    const hasSecurity = ctx.security?.hasEnvSecrets ?? false;

    const allDeps = [
      ...(ctx.dependencies?.production ?? []),
      ...(ctx.dependencies?.development ?? []),
    ];

    // Detect whether Clerk is actually present in the project
    const hasClerkDep = allDeps.some(d =>
      RecommendationEngine.CLERK_DEP_PATTERNS.some(p =>
        (d.name ?? "").toLowerCase().includes(p.toLowerCase())
      )
    );

    // Detect session-based / Replit Auth (SESSION_SECRET present, no Clerk packages)
    const requiredVars: string[] = ctx.environment?.required ?? [];
    const hasSessionAuth =
      requiredVars.includes("SESSION_SECRET") ||
      providers.some(p => /session|replit/i.test(p));

    // If the project manages auth itself (session/Replit Auth) and has no Clerk deps,
    // don't inject a third-party auth provider recommendation.
    if (!authAnswer && !hasClerkDep && hasSessionAuth) return null;

    // Also skip entirely when no auth signals are present at all
    if (!authAnswer && !hasAuth && !hasSecurity && !hasClerkDep) return null;

    let name = "Clerk";
    let compat = 88;
    let confidence = 85;
    let reason = "Clerk provides the best developer experience with prebuilt UI components and 10K MAU free.";
    let alternatives: AlternativeProvider[] = [
      { name: "Auth0", reason: "Enterprise-grade with SAML/LDAP support", estimatedMonthlyCost: "$0–$23" },
      { name: "Supabase Auth", reason: "Integrated with Supabase database", estimatedMonthlyCost: "$0–$25" },
    ];

    if (authAnswer) {
      name = authAnswer;
      compat = 85;
      confidence = 92;
      reason = `You selected ${authAnswer} as your authentication provider.`;
      alternatives = [];
    } else if (hasClerkDep) {
      name = "Clerk";
      compat = 95;
      confidence = 95;
      reason = "Clerk was detected in your project dependencies.";
      alternatives = [];
    } else if (hasAuth && providers.some((p: string) => p.toLowerCase().includes("auth0"))) {
      name = "Auth0";
      compat = 90;
      confidence = 88;
      reason = "Auth0 was detected in your project dependencies.";
    } else if (hasAuth && providers.some((p: string) => p.toLowerCase().includes("firebase"))) {
      name = "Auth0";
      compat = 88;
      confidence = 82;
      reason = "Firebase Auth pattern detected. Auth0 is a recommended managed alternative.";
    } else if (hasSecurity) {
      name = "Clerk";
      compat = 90;
      confidence = 87;
      reason = "Clerk is recommended for your app's security requirements with built-in session management.";
    }

    const knowledge = PROVIDER_KNOWLEDGE[name] ?? PROVIDER_KNOWLEDGE["Clerk"]!;

    return {
      role: "authentication",
      providerName: name,
      reason,
      compatibilityScore: compat,
      confidenceScore: confidence,
      estimatedMonthlyCost: knowledge.baseMonthly,
      estimatedBuildTime: "10–20 minutes",
      estimatedDeploymentTime: "5 minutes",
      alternatives,
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── AI Provider ─────────────────────────────────────────────────────────────

  private buildAIProvider(ctx: AIContext, answers: AnswerMap): ProviderRecommendation | null {
    const aiAnswer = answers["ai_provider"];
    const allDeps = [
      ...ctx.dependencies.production,
      ...ctx.dependencies.development,
    ];
    const hasAI =
      aiAnswer ||
      allDeps.some((d) =>
        ["openai", "anthropic", "langchain", "transformers", "cohere", "replicate"].some((ai) =>
          d.name?.toLowerCase().includes(ai)
        )
      );

    if (!hasAI) return null;

    let name = "OpenAI";
    let compat = 90;
    let confidence = 88;
    let reason = "OpenAI GPT-4o is the strongest general-purpose model with the widest ecosystem support.";
    let alternatives: AlternativeProvider[] = [
      { name: "Anthropic", reason: "Claude 3.5 Sonnet excels at long context and reasoning", estimatedMonthlyCost: "$5–$80+" },
      { name: "Google Gemini", reason: "Best value for high-volume use cases", estimatedMonthlyCost: "$5–$60+" },
    ];

    if (aiAnswer) {
      name = aiAnswer;
      compat = 85;
      confidence = 92;
      reason = `You selected ${aiAnswer} as your AI provider.`;
      alternatives = [];
    } else if (
      allDeps.some((d) => d.name?.toLowerCase().includes("anthropic"))
    ) {
      name = "Anthropic";
      compat = 92;
      confidence = 90;
      reason = "Anthropic was detected in your project dependencies.";
      alternatives = [
        { name: "OpenAI", reason: "Broadest ecosystem and GPT-4o capability", estimatedMonthlyCost: "$5–$100+" },
      ];
    }

    const knowledge = PROVIDER_KNOWLEDGE[name] ?? PROVIDER_KNOWLEDGE["OpenAI"]!;

    return {
      role: "ai_provider",
      providerName: name,
      reason,
      compatibilityScore: compat,
      confidenceScore: confidence,
      estimatedMonthlyCost: knowledge.baseMonthly,
      estimatedBuildTime: "5 minutes",
      estimatedDeploymentTime: "2 minutes",
      alternatives,
      pros: knowledge.pros,
      cons: knowledge.cons,
      tradeOffs: knowledge.tradeOffs,
    };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  private detectPrimaryFramework(ctx: AIContext): string {
    const frameworks = ctx.frameworks ?? [];
    for (const fw of frameworks) {
      const name = (fw.name ?? "").toLowerCase();
      if (name.includes("next")) return "nextjs";
      if (name.includes("react")) return "react";
      if (name.includes("vue")) return "vue";
      if (name.includes("angular")) return "angular";
      if (name.includes("svelte")) return "svelte";
      if (name.includes("vite")) return "vite";
    }
    return "generic";
  }
}

export const recommendationEngine = new RecommendationEngine();
