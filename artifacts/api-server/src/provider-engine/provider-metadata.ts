// ──────────────────────────────────────────────────────────────────────────────
// Provider Intelligence Engine — Built-in Provider Knowledge Base
// All 35+ providers across 12 types
// ──────────────────────────────────────────────────────────────────────────────

import type { ProviderMetadata } from "./types";

const FREE_USD: import("./types").ProviderPricing = {
  currency: "USD", usageBased: false, freeTier: true, notes: "",
  tiers: [
    { tier: "free",       monthlyCost: 0,  features: ["Free tier"], limits: {} },
    { tier: "pro",        monthlyCost: 20, features: ["Pro tier"],  limits: {} },
    { tier: "enterprise", monthlyCost: "custom", features: ["Enterprise"], limits: {} },
  ],
};

// ─── Hosting Providers ────────────────────────────────────────────────────────

const vercel: ProviderMetadata = {
  id: "vercel", slug: "vercel", type: "hosting",
  name: "Vercel", description: "Frontend cloud platform with edge functions and global CDN.",
  website: "https://vercel.com", status: "active", logoUrl: "", tags: ["frontend", "edge", "next.js"],
  supportedFrameworks: ["Next.js", "Nuxt", "SvelteKit", "Astro", "Remix", "Vite", "CRA"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby"],
  supportedDatabases: ["PostgreSQL", "MySQL", "Redis", "MongoDB"],
  regions: ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "ap-northeast-1"],
  scalingModel: "serverless",
  envVarPatterns: ["NEXT_PUBLIC_*", "VERCEL_URL", "VERCEL_ENV"],
  secretsSupport: "Environment Variables in dashboard, encrypted at rest",
  freeTierAvailable: true, bandwidthGb: 100, buildMinutes: 6000,
  execTimeoutSec: 10, requestTimeoutSec: 10,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Serverless functions max 10s on hobby, 60s on pro",
    "No persistent filesystem",
    "Cold start latency on free tier",
    "No WebSocket on Edge Functions",
  ],
  knownAdvantages: [
    "Best-in-class Next.js support",
    "Global edge network (300+ locations)",
    "Zero-config deployments",
    "Preview deployments per branch",
    "Built-in analytics and monitoring",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Bandwidth overages billed separately",
    tiers: [
      { tier: "free",       monthlyCost: 0,   features: ["100GB bandwidth", "6000 build min", "Edge functions"], limits: { bandwidth: "100GB" } },
      { tier: "pro",        monthlyCost: 20,  features: ["1TB bandwidth", "Unlimited bandwidth overages"], limits: { bandwidth: "1TB" } },
      { tier: "enterprise", monthlyCost: "custom", features: ["SLA", "SSO", "Advanced security"], limits: {} },
    ],
  },
  version: 1,
};

const netlify: ProviderMetadata = {
  id: "netlify", slug: "netlify", type: "hosting",
  name: "Netlify", description: "Web development platform with CI/CD, serverless functions, and CDN.",
  website: "https://netlify.com", status: "active", logoUrl: "", tags: ["frontend", "jamstack", "cdn"],
  supportedFrameworks: ["Next.js", "Gatsby", "Nuxt", "Astro", "Hugo", "Jekyll", "Eleventy"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby"],
  supportedDatabases: ["PostgreSQL", "MongoDB", "FaunaDB"],
  regions: ["us-east-1", "eu-west-1", "ap-southeast-1"],
  scalingModel: "serverless",
  envVarPatterns: ["NETLIFY_*", "VITE_*", "GATSBY_*"],
  secretsSupport: "Environment variables with branch scoping",
  freeTierAvailable: true, bandwidthGb: 100, buildMinutes: 300,
  execTimeoutSec: 10, requestTimeoutSec: 26,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Build minutes limited on free tier (300/month)",
    "No server-side rendering without adapters",
    "Function execution limited to 10s on free",
  ],
  knownAdvantages: [
    "Easy CI/CD pipeline",
    "Form handling built-in",
    "Split testing and feature flags",
    "Identity and auth primitives",
    "Plugin ecosystem",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["100GB bandwidth", "300 build min"], limits: {} },
      { tier: "pro",     monthlyCost: 19, features: ["400GB bandwidth", "25000 build min"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["Custom"], limits: {} },
    ],
  },
  version: 1,
};

const render: ProviderMetadata = {
  id: "render", slug: "render", type: "hosting",
  name: "Render", description: "Unified cloud to build and run all your apps with free TLS, global CDN, and auto deploys.",
  website: "https://render.com", status: "active", logoUrl: "", tags: ["fullstack", "docker", "postgres"],
  supportedFrameworks: ["Express", "FastAPI", "Django", "Rails", "Spring", "Next.js", "Vite"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Ruby", "Go", "Rust", "Elixir", "Java"],
  supportedDatabases: ["PostgreSQL", "Redis", "MongoDB"],
  regions: ["Oregon", "Frankfurt", "Singapore", "Ohio"],
  scalingModel: "container",
  envVarPatterns: ["RENDER_*", "DATABASE_URL", "REDIS_URL"],
  secretsSupport: "Environment groups, secret files",
  freeTierAvailable: true, memoryMb: 512, execTimeoutSec: 400, requestTimeoutSec: 400,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Free services spin down after 15 minutes of inactivity",
    "Free PostgreSQL expires after 90 days",
    "Limited build resources on free",
  ],
  knownAdvantages: [
    "Full Docker support",
    "Managed PostgreSQL with backups",
    "Private networking between services",
    "Zero-config SSL",
    "Affordable pricing for teams",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Per service pricing",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["512MB RAM", "0.1 CPU"], limits: { memory: "512MB" } },
      { tier: "starter", monthlyCost: 7,  features: ["512MB RAM", "0.5 CPU", "Always-on"], limits: {} },
      { tier: "pro",     monthlyCost: 25, features: ["2GB RAM", "1 CPU"], limits: {} },
    ],
  },
  version: 1,
};

const railway: ProviderMetadata = {
  id: "railway", slug: "railway", type: "hosting",
  name: "Railway", description: "Infrastructure platform for deploying code with databases in one click.",
  website: "https://railway.app", status: "active", logoUrl: "", tags: ["fullstack", "databases", "devops"],
  supportedFrameworks: ["Express", "Next.js", "Django", "FastAPI", "Rails", "Laravel", "Spring"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Ruby", "Go", "Java", "PHP", "Rust"],
  supportedDatabases: ["PostgreSQL", "MySQL", "Redis", "MongoDB"],
  regions: ["us-west-2", "eu-west-4"],
  scalingModel: "container",
  envVarPatterns: ["RAILWAY_*", "DATABASE_URL", "REDIS_URL", "PORT"],
  secretsSupport: "Environment variables with project/service scoping",
  freeTierAvailable: true, memoryMb: 512, cpuCores: 0.5,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Usage-based billing can be hard to predict",
    "Limited regions compared to AWS/GCP",
    "Free tier has execution hour limits",
  ],
  knownAdvantages: [
    "Instant database provisioning",
    "Excellent developer experience",
    "Usage-based pricing scales to zero",
    "GitHub integration for auto-deploys",
    "Nixpacks for zero-config builds",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "$5 free credit per month",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["$5 credit/month"], limits: { execHours: "500/month" } },
      { tier: "pro",     monthlyCost: 20, features: ["$20 credit included", "Priority support"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["SLA", "Custom limits"], limits: {} },
    ],
  },
  version: 1,
};

const flyio: ProviderMetadata = {
  id: "fly-io", slug: "fly-io", type: "hosting",
  name: "Fly.io", description: "Platform for running full stack apps and databases close to your users globally.",
  website: "https://fly.io", status: "active", logoUrl: "", tags: ["edge", "docker", "global", "websocket"],
  supportedFrameworks: ["Express", "FastAPI", "Rails", "Phoenix", "Laravel", "Django", "Elixir"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Ruby", "Go", "Rust", "Elixir", "Java"],
  supportedDatabases: ["PostgreSQL", "SQLite", "Redis", "MySQL"],
  regions: ["ams", "cdg", "dfw", "ewr", "fra", "gru", "hkg", "iad", "lax", "lhr", "maa", "nrt", "ord", "scl", "sea", "sin", "sjc", "syd", "yyz"],
  scalingModel: "container",
  envVarPatterns: ["FLY_*", "DATABASE_URL", "REDIS_URL", "PORT"],
  secretsSupport: "flyctl secrets set, encrypted at rest",
  freeTierAvailable: true, memoryMb: 256, cpuCores: 1,
  execTimeoutSec: 0, requestTimeoutSec: 0,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Learning curve with flyctl CLI",
    "Machine concept can be confusing",
    "No managed Postgres backups on free",
  ],
  knownAdvantages: [
    "True global edge deployment (30+ regions)",
    "Persistent volume support",
    "WebSocket and long-running connections",
    "Wireguard private networking",
    "Excellent for stateful workloads",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Pay for what you use",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["3 shared VMs", "3GB storage", "160GB transfer"], limits: {} },
      { tier: "pro",     monthlyCost: "usage-based", features: ["Dedicated VMs", "Volumes", "Global"], limits: {} },
    ],
  },
  version: 1,
};

const cloudflarePagesProvider: ProviderMetadata = {
  id: "cloudflare-pages", slug: "cloudflare-pages", type: "hosting",
  name: "Cloudflare Pages", description: "JAMstack platform with Cloudflare Workers for edge computing.",
  website: "https://pages.cloudflare.com", status: "active", logoUrl: "", tags: ["edge", "cdn", "workers"],
  supportedFrameworks: ["Next.js", "Nuxt", "SvelteKit", "Astro", "Remix", "Gatsby", "Hugo"],
  supportedLanguages: ["TypeScript", "JavaScript"],
  supportedDatabases: ["D1", "KV", "R2"],
  regions: ["global-edge"],
  scalingModel: "edge",
  envVarPatterns: ["CLOUDFLARE_*", "CF_PAGES_*"],
  secretsSupport: "Encrypted environment variables per environment",
  freeTierAvailable: true, bandwidthGb: 0, buildMinutes: 0,
  execTimeoutSec: 30, requestTimeoutSec: 30,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Workers have 128MB memory limit",
    "No Node.js built-ins in Workers runtime",
    "D1 is still in beta",
    "Cold starts at edge can vary",
  ],
  knownAdvantages: [
    "Unlimited bandwidth on free tier",
    "200+ edge locations worldwide",
    "Zero cold starts (V8 isolates)",
    "R2 storage with no egress fees",
    "Integrated DDoS protection",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["Unlimited bandwidth", "500 builds/month"], limits: {} },
      { tier: "pro",  monthlyCost: 20, features: ["Early access features", "Advanced analytics"], limits: {} },
    ],
  },
  version: 1,
};

const digitaloceanAppPlatform: ProviderMetadata = {
  id: "digitalocean-app-platform", slug: "digitalocean-app-platform", type: "hosting",
  name: "DigitalOcean App Platform", description: "PaaS solution for deploying apps from Git with automatic scaling.",
  website: "https://digitalocean.com/products/app-platform", status: "active", logoUrl: "", tags: ["paas", "docker", "kubernetes"],
  supportedFrameworks: ["Express", "Next.js", "Django", "Rails", "Spring", "Laravel", "Gatsby"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Ruby", "Go", "PHP", "Java"],
  supportedDatabases: ["PostgreSQL", "MySQL", "Redis", "MongoDB"],
  regions: ["nyc", "sfo", "ams", "sgp", "lon", "fra", "tor", "blr", "syd"],
  scalingModel: "container",
  envVarPatterns: ["APP_URL", "DATABASE_URL", "REDIS_URL"],
  secretsSupport: "Encrypted app-level environment variables",
  freeTierAvailable: true, memoryMb: 512,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Free tier limited to static sites only",
    "Less edge coverage than Vercel/Cloudflare",
    "Slower build times than competitors",
  ],
  knownAdvantages: [
    "Predictable pricing",
    "Managed databases deeply integrated",
    "Good Kubernetes integration",
    "Monitoring and alerting built-in",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["Static sites", "3 apps"], limits: {} },
      { tier: "starter", monthlyCost: 5,  features: ["512MB RAM", "1 vCPU"], limits: {} },
      { tier: "pro",     monthlyCost: 12, features: ["1GB RAM", "1 vCPU"], limits: {} },
    ],
  },
  version: 1,
};

const awsAmplify: ProviderMetadata = {
  id: "aws-amplify", slug: "aws-amplify", type: "hosting",
  name: "AWS Amplify", description: "Full-stack platform for web and mobile apps with AWS service integrations.",
  website: "https://aws.amazon.com/amplify", status: "active", logoUrl: "", tags: ["aws", "fullstack", "mobile"],
  supportedFrameworks: ["Next.js", "Nuxt", "React", "Angular", "Vue", "Gatsby"],
  supportedLanguages: ["TypeScript", "JavaScript", "Swift", "Kotlin"],
  supportedDatabases: ["DynamoDB", "Aurora", "RDS", "S3"],
  regions: ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "ap-northeast-1"],
  scalingModel: "serverless",
  envVarPatterns: ["AWS_*", "AMPLIFY_*", "REACT_APP_*"],
  secretsSupport: "AWS Secrets Manager integration",
  freeTierAvailable: true, bandwidthGb: 15, buildMinutes: 1000,
  execTimeoutSec: 900,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Complex AWS IAM permissions required",
    "Vendor lock-in to AWS ecosystem",
    "Steeper learning curve",
    "Cost unpredictability at scale",
  ],
  knownAdvantages: [
    "Full AWS ecosystem integration",
    "Managed authentication with Cognito",
    "GraphQL API via AppSync",
    "Offline-first data sync",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "AWS Free Tier applies",
    tiers: [
      { tier: "free", monthlyCost: 0,  features: ["1000 build min/month", "15GB served"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["Pay per build minute", "Per GB served"], limits: {} },
    ],
  },
  version: 1,
};

const azureStaticApps: ProviderMetadata = {
  id: "azure-static-apps", slug: "azure-static-apps", type: "hosting",
  name: "Azure Static Web Apps", description: "Static site hosting with Azure Functions backend and GitHub Actions CI/CD.",
  website: "https://azure.microsoft.com/en-us/products/app-service/static", status: "active", logoUrl: "", tags: ["azure", "microsoft", "static"],
  supportedFrameworks: ["React", "Angular", "Vue", "Blazor", "Next.js", "Nuxt", "Gatsby"],
  supportedLanguages: ["TypeScript", "JavaScript", "C#", "Python", "Java"],
  supportedDatabases: ["Cosmos DB", "Azure SQL", "MongoDB"],
  regions: ["eastus", "westeurope", "eastasia", "australiaeast"],
  scalingModel: "serverless",
  envVarPatterns: ["AZURE_*", "VITE_*", "REACT_APP_*"],
  secretsSupport: "Azure Key Vault integration",
  freeTierAvailable: true, bandwidthGb: 100,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Azure Functions limit 1.5GB memory on free",
    "Requires GitHub or Azure DevOps for CI/CD",
    "Limited non-Microsoft ecosystem support",
  ],
  knownAdvantages: [
    "Deep Microsoft/Azure ecosystem integration",
    "Free SSL and custom domains",
    "Global CDN distribution",
    "GitHub Actions integration",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["100GB bandwidth"], limits: {} },
      { tier: "starter", monthlyCost: 9,  features: ["SLA", "Staging environments"], limits: {} },
    ],
  },
  version: 1,
};

const googleCloudRun: ProviderMetadata = {
  id: "google-cloud-run", slug: "google-cloud-run", type: "hosting",
  name: "Google Cloud Run", description: "Fully managed serverless container platform on Google Cloud infrastructure.",
  website: "https://cloud.google.com/run", status: "active", logoUrl: "", tags: ["gcp", "containers", "serverless"],
  supportedFrameworks: ["Express", "FastAPI", "Django", "Spring", "Rails", "Laravel"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Java", "Ruby", "PHP", "Rust"],
  supportedDatabases: ["Cloud SQL", "Firestore", "BigQuery", "Redis", "MongoDB"],
  regions: ["us-central1", "us-east1", "europe-west1", "asia-east1", "asia-northeast1", "australia-southeast1"],
  scalingModel: "serverless",
  envVarPatterns: ["GOOGLE_*", "GCLOUD_*", "GCP_*"],
  secretsSupport: "Google Secret Manager integration",
  freeTierAvailable: true, memoryMb: 512, cpuCores: 1, execTimeoutSec: 3600, requestTimeoutSec: 3600,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Cold starts can be significant for large images",
    "GCP IAM complexity",
    "Cost can escalate with high traffic",
  ],
  knownAdvantages: [
    "Scale to zero by default",
    "Any language via containers",
    "Deep GCP ecosystem integration",
    "Excellent observability with Cloud Monitoring",
    "Long request timeouts (up to 60 min)",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "2M requests/month free",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["2M requests", "360K vCPU-sec", "180K GB-sec"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["Beyond free tier usage"], limits: {} },
    ],
  },
  version: 1,
};

// ─── Database Providers ───────────────────────────────────────────────────────

const neon: ProviderMetadata = {
  id: "neon", slug: "neon", type: "database",
  name: "Neon", description: "Serverless PostgreSQL with branching, autoscaling, and instant scale-to-zero.",
  website: "https://neon.tech", status: "active", logoUrl: "", tags: ["postgres", "serverless", "branching"],
  supportedFrameworks: ["Drizzle", "Prisma", "TypeORM", "Sequelize"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby", "Java"],
  supportedDatabases: ["PostgreSQL"],
  regions: ["us-east-2", "eu-central-1", "ap-southeast-1"],
  scalingModel: "serverless",
  envVarPatterns: ["DATABASE_URL", "PGHOST", "PGUSER", "PGPASSWORD"],
  secretsSupport: "Connection string with password in DATABASE_URL",
  freeTierAvailable: true, storageGb: 0.5,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Scale-to-zero has cold start latency (500ms–2s)",
    "No support for extensions that require shared memory",
    "Limited to PostgreSQL only",
  ],
  knownAdvantages: [
    "Database branching like Git",
    "Autoscaling compute",
    "Serverless — scales to zero",
    "Point-in-time restore",
    "Compatible with all Postgres clients",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Storage and compute billed separately",
    tiers: [
      { tier: "free",    monthlyCost: 0,   features: ["0.5GB storage", "191 compute-hours"], limits: {} },
      { tier: "pro",     monthlyCost: 19,  features: ["Unlimited projects", "Branching"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["SLA", "HIPAA"], limits: {} },
    ],
  },
  version: 1,
};

const supabaseDb: ProviderMetadata = {
  id: "supabase", slug: "supabase", type: "database",
  name: "Supabase", description: "Open source Firebase alternative with PostgreSQL, Auth, Storage, and Edge Functions.",
  website: "https://supabase.com", status: "active", logoUrl: "", tags: ["postgres", "realtime", "open-source", "auth", "storage"],
  supportedFrameworks: ["Drizzle", "Prisma", "Supabase JS", "TypeORM"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Dart", "Swift", "Kotlin"],
  supportedDatabases: ["PostgreSQL"],
  regions: ["us-east-1", "us-west-1", "eu-west-2", "ap-southeast-1", "ap-northeast-1", "sa-east-1"],
  scalingModel: "managed",
  envVarPatterns: ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL"],
  secretsSupport: "Supabase Vault for secrets",
  freeTierAvailable: true, storageGb: 0.5, bandwidthGb: 5,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Projects pause after 1 week inactivity on free",
    "Row Level Security required for multi-tenant",
    "Pricing can be complex at scale",
  ],
  knownAdvantages: [
    "All-in-one: DB + Auth + Storage + Functions",
    "Real-time subscriptions built-in",
    "Auto-generated REST and GraphQL APIs",
    "Open source — can self-host",
    "Row Level Security support",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "",
    tiers: [
      { tier: "free",    monthlyCost: 0,   features: ["2 projects", "0.5GB DB", "5GB bandwidth"], limits: {} },
      { tier: "pro",     monthlyCost: 25,  features: ["8GB DB", "250GB bandwidth", "7-day backups"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["SLA", "Dedicated"], limits: {} },
    ],
  },
  version: 1,
};

const mongodbAtlas: ProviderMetadata = {
  id: "mongodb-atlas", slug: "mongodb-atlas", type: "database",
  name: "MongoDB Atlas", description: "Fully managed multi-cloud MongoDB database service.",
  website: "https://mongodb.com/atlas", status: "active", logoUrl: "", tags: ["mongodb", "nosql", "document", "atlas"],
  supportedFrameworks: ["Mongoose", "Prisma", "TypeORM"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Java", "Go", "C#", "Ruby"],
  supportedDatabases: ["MongoDB"],
  regions: ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "ap-northeast-1"],
  scalingModel: "managed",
  envVarPatterns: ["MONGODB_URI", "MONGODB_URL", "MONGO_URL"],
  secretsSupport: "Connection string credentials, X.509 certs",
  freeTierAvailable: true, storageGb: 0.5,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "No SQL support (only MQL)",
    "Expensive at high storage volumes",
    "ACID transactions only at replica level",
  ],
  knownAdvantages: [
    "Flexible document schema",
    "Multi-cloud replication",
    "Atlas Search built-in",
    "Excellent aggregation pipeline",
    "Global clusters for geo-distribution",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "M0 free cluster",
    tiers: [
      { tier: "free",    monthlyCost: 0,   features: ["512MB storage", "Shared cluster"], limits: {} },
      { tier: "starter", monthlyCost: 57,  features: ["Dedicated M10 cluster"], limits: {} },
      { tier: "pro",     monthlyCost: 189, features: ["M30 cluster", "Backups"], limits: {} },
    ],
  },
  version: 1,
};

const planetscale: ProviderMetadata = {
  id: "planetscale", slug: "planetscale", type: "database",
  name: "PlanetScale", description: "MySQL-compatible serverless database with branching and non-blocking schema changes.",
  website: "https://planetscale.com", status: "active", logoUrl: "", tags: ["mysql", "vitess", "branching", "serverless"],
  supportedFrameworks: ["Prisma", "Drizzle", "TypeORM", "Sequelize"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby", "Java"],
  supportedDatabases: ["MySQL"],
  regions: ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "ap-northeast-1"],
  scalingModel: "serverless",
  envVarPatterns: ["DATABASE_URL", "PLANETSCALE_URL"],
  secretsSupport: "Connection string with username/password",
  freeTierAvailable: false, storageGb: 10,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "No foreign key constraints (Vitess limitation)",
    "MySQL only",
    "Free hobby plan discontinued",
    "Not ideal for complex joins",
  ],
  knownAdvantages: [
    "Database branching for schema migrations",
    "Non-blocking schema changes",
    "Automatic horizontal sharding",
    "Excellent query performance",
  ],
  pricing: {
    currency: "USD", freeTier: false, usageBased: true, notes: "",
    tiers: [
      { tier: "starter", monthlyCost: 39, features: ["10GB storage", "1B row reads"], limits: {} },
      { tier: "pro",     monthlyCost: 99, features: ["100GB storage", "Unlimited reads"], limits: {} },
    ],
  },
  version: 1,
};

const turso: ProviderMetadata = {
  id: "turso", slug: "turso", type: "database",
  name: "Turso", description: "Edge database powered by libSQL (SQLite fork) with multi-region replication.",
  website: "https://turso.tech", status: "active", logoUrl: "", tags: ["sqlite", "edge", "libsql", "embedded"],
  supportedFrameworks: ["Drizzle", "Prisma"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Rust"],
  supportedDatabases: ["SQLite", "libSQL"],
  regions: ["global-edge"],
  scalingModel: "edge",
  envVarPatterns: ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"],
  secretsSupport: "Auth tokens per database",
  freeTierAvailable: true, storageGb: 9,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "SQLite feature set (no advanced PostgreSQL features)",
    "Eventual consistency for replicas",
    "Limited ecosystem compared to PostgreSQL",
  ],
  knownAdvantages: [
    "Ultra-low latency at the edge",
    "Embedded database — zero network hops",
    "Per-user/tenant database model",
    "Generous free tier (500 databases)",
    "Excellent with Cloudflare Workers",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["500 databases", "9GB storage", "1B reads"], limits: {} },
      { tier: "starter", monthlyCost: 29, features: ["Unlimited databases", "24GB storage"], limits: {} },
    ],
  },
  version: 1,
};

const railwayPostgres: ProviderMetadata = {
  id: "railway-postgres", slug: "railway-postgres", type: "database",
  name: "Railway PostgreSQL", description: "Managed PostgreSQL database plugin on Railway infrastructure.",
  website: "https://railway.app/new/postgresql", status: "active", logoUrl: "", tags: ["postgres", "railway", "managed"],
  supportedFrameworks: ["Drizzle", "Prisma", "TypeORM", "Sequelize"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby", "Java"],
  supportedDatabases: ["PostgreSQL"],
  regions: ["us-west-2", "eu-west-4"],
  scalingModel: "managed",
  envVarPatterns: ["DATABASE_URL", "PGHOST", "PGPORT", "PGUSER", "PGPASSWORD"],
  secretsSupport: "Auto-injected Railway environment variables",
  freeTierAvailable: true, storageGb: 1,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Limited regions",
    "No advanced HA on free",
    "Storage limited without Pro plan",
  ],
  knownAdvantages: [
    "One-click provisioning",
    "Auto-linked to Railway services",
    "Automatic DATABASE_URL injection",
    "Backups included",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Billed per usage",
    tiers: [
      { tier: "free", monthlyCost: 0,  features: ["$5 credit/month", "1GB storage"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["Unlimited storage", "Priority"], limits: {} },
    ],
  },
  version: 1,
};

// ─── Storage Providers ────────────────────────────────────────────────────────

const cloudinary: ProviderMetadata = {
  id: "cloudinary", slug: "cloudinary", type: "storage",
  name: "Cloudinary", description: "Media management platform with image/video transformation and CDN delivery.",
  website: "https://cloudinary.com", status: "active", logoUrl: "", tags: ["media", "images", "video", "cdn", "transform"],
  supportedFrameworks: ["React", "Vue", "Angular", "Next.js"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Ruby", "Java", "PHP"],
  supportedDatabases: [],
  regions: ["us-east-1", "eu-west-1", "ap-southeast-1"],
  scalingModel: "managed",
  envVarPatterns: ["CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
  secretsSupport: "API key + secret pair",
  freeTierAvailable: true, storageGb: 25, bandwidthGb: 25,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Transformation costs can escalate",
    "Monthly transformation limits on free",
    "Proprietary transformation URL syntax",
  ],
  knownAdvantages: [
    "On-the-fly image/video transformations",
    "AI-powered cropping and background removal",
    "Global CDN delivery",
    "Rich SDKs for all platforms",
    "Video transcoding included",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Credits-based system",
    tiers: [
      { tier: "free",    monthlyCost: 0,   features: ["25GB storage", "25GB bandwidth"], limits: {} },
      { tier: "starter", monthlyCost: 89,  features: ["225GB storage", "225GB bandwidth"], limits: {} },
      { tier: "pro",     monthlyCost: 224, features: ["Custom"], limits: {} },
    ],
  },
  version: 1,
};

const awsS3: ProviderMetadata = {
  id: "aws-s3", slug: "aws-s3", type: "storage",
  name: "AWS S3", description: "Industry-standard object storage with unlimited scalability and 11 nines durability.",
  website: "https://aws.amazon.com/s3", status: "active", logoUrl: "", tags: ["aws", "object-storage", "enterprise"],
  supportedFrameworks: ["AWS SDK", "MinIO SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Java", "Go", "Ruby", "PHP", "C#"],
  supportedDatabases: [],
  regions: ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1", "ap-northeast-1", "sa-east-1"],
  scalingModel: "managed",
  envVarPatterns: ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "S3_BUCKET"],
  secretsSupport: "IAM roles, access keys",
  freeTierAvailable: true, storageGb: 5,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Egress fees can be expensive",
    "Complex IAM permissions",
    "No built-in CDN (need CloudFront separately)",
    "Eventual consistency for some operations",
  ],
  knownAdvantages: [
    "11 nines (99.999999999%) durability",
    "Unlimited storage",
    "Lifecycle policies and intelligent tiering",
    "Industry standard — massive ecosystem",
    "Versioning and object lock",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "$0.023/GB/month standard",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["5GB storage", "20K GET requests"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["Pay per GB stored + requests"], limits: {} },
    ],
  },
  version: 1,
};

const cloudflareR2: ProviderMetadata = {
  id: "cloudflare-r2", slug: "cloudflare-r2", type: "storage",
  name: "Cloudflare R2", description: "S3-compatible object storage with zero egress fees.",
  website: "https://cloudflare.com/developer-platform/r2", status: "active", logoUrl: "", tags: ["s3-compatible", "no-egress", "cloudflare"],
  supportedFrameworks: ["AWS SDK", "MinIO SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go"],
  supportedDatabases: [],
  regions: ["global"],
  scalingModel: "managed",
  envVarPatterns: ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_ACCOUNT_ID", "R2_BUCKET"],
  secretsSupport: "API tokens per bucket",
  freeTierAvailable: true, storageGb: 10,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "No storage classes",
    "Limited metadata compared to S3",
    "Workers required for advanced access patterns",
  ],
  knownAdvantages: [
    "Zero egress fees",
    "S3-compatible API",
    "10GB free forever",
    "Cloudflare CDN integration",
    "Class A operations free up to 1M",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "No egress fees ever",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["10GB storage", "1M Class A ops", "10M Class B ops"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["$0.015/GB beyond free"], limits: {} },
    ],
  },
  version: 1,
};

const supabaseStorage: ProviderMetadata = {
  id: "supabase-storage", slug: "supabase-storage", type: "storage",
  name: "Supabase Storage", description: "S3-compatible file storage with Row Level Security built on Supabase.",
  website: "https://supabase.com/storage", status: "active", logoUrl: "", tags: ["supabase", "s3-compatible", "rls"],
  supportedFrameworks: ["Supabase JS", "React", "Vue", "Next.js"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Dart"],
  supportedDatabases: [],
  regions: ["us-east-1", "eu-west-2", "ap-southeast-1"],
  scalingModel: "managed",
  envVarPatterns: ["SUPABASE_URL", "SUPABASE_ANON_KEY"],
  secretsSupport: "Supabase auth tokens",
  freeTierAvailable: true, storageGb: 1, bandwidthGb: 2,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Tied to Supabase project",
    "Limited CDN coverage vs Cloudinary",
    "No built-in media transformations",
  ],
  knownAdvantages: [
    "RLS policies for storage access control",
    "Tight Supabase auth integration",
    "S3-compatible API",
    "Image transformations on Pro+",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Included with Supabase plan",
    tiers: [
      { tier: "free", monthlyCost: 0,  features: ["1GB storage", "2GB bandwidth"], limits: {} },
      { tier: "pro",  monthlyCost: 25, features: ["100GB storage", "200GB bandwidth"], limits: {} },
    ],
  },
  version: 1,
};

const firebaseStorage: ProviderMetadata = {
  id: "firebase-storage", slug: "firebase-storage", type: "storage",
  name: "Firebase Storage", description: "Google Cloud Storage backed file storage with Firebase SDK and security rules.",
  website: "https://firebase.google.com/products/storage", status: "active", logoUrl: "", tags: ["google", "firebase", "mobile"],
  supportedFrameworks: ["React", "Angular", "Vue", "React Native", "Flutter"],
  supportedLanguages: ["TypeScript", "JavaScript", "Swift", "Kotlin", "Dart"],
  supportedDatabases: [],
  regions: ["us-central1", "europe-west1", "asia-east1"],
  scalingModel: "serverless",
  envVarPatterns: ["FIREBASE_STORAGE_BUCKET", "FIREBASE_API_KEY"],
  secretsSupport: "Firebase service account keys",
  freeTierAvailable: true, storageGb: 5, bandwidthGb: 1,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Egress fees on Spark (free) plan",
    "Google Cloud lock-in",
    "No server-side transformations",
  ],
  knownAdvantages: [
    "Firebase Security Rules for access control",
    "Excellent mobile SDK",
    "Real-time upload/download progress",
    "Offline support with Firebase",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Blaze plan required for egress",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["5GB storage", "1GB/day download"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["$0.026/GB storage", "$0.12/GB download"], limits: {} },
    ],
  },
  version: 1,
};

// ─── Auth Providers ───────────────────────────────────────────────────────────

const clerk: ProviderMetadata = {
  id: "clerk", slug: "clerk", type: "auth",
  name: "Clerk", description: "Drop-in auth and user management with pre-built UI components.",
  website: "https://clerk.com", status: "active", logoUrl: "", tags: ["auth", "user-management", "b2b", "organizations"],
  supportedFrameworks: ["Next.js", "React", "Remix", "Astro", "Expo", "Nuxt"],
  supportedLanguages: ["TypeScript", "JavaScript"],
  supportedDatabases: [],
  regions: ["global"],
  scalingModel: "managed",
  envVarPatterns: ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY", "CLERK_WEBHOOK_SECRET"],
  secretsSupport: "Clerk dashboard secrets management",
  freeTierAvailable: true,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Pricing escalates with MAU",
    "Mostly JavaScript/TypeScript ecosystem",
    "Vendor lock-in for user data",
  ],
  knownAdvantages: [
    "Pre-built UI components for sign-in/sign-up",
    "Organization and B2B support",
    "Session management built-in",
    "Webhooks for user events",
    "Multi-session support",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "$0.02/MAU beyond free",
    tiers: [
      { tier: "free",       monthlyCost: 0,   features: ["10K MAU", "All features"], limits: { mau: 10000 } },
      { tier: "pro",        monthlyCost: 25,  features: ["25K MAU included"], limits: { mau: 25000 } },
      { tier: "enterprise", monthlyCost: "custom", features: ["SLA", "Custom domain"], limits: {} },
    ],
  },
  version: 1,
};

const supabaseAuth: ProviderMetadata = {
  id: "supabase-auth", slug: "supabase-auth", type: "auth",
  name: "Supabase Auth", description: "Open source auth with JWT, OAuth providers, and Row Level Security integration.",
  website: "https://supabase.com/auth", status: "active", logoUrl: "", tags: ["supabase", "jwt", "oauth", "open-source"],
  supportedFrameworks: ["React", "Vue", "Angular", "Next.js", "SvelteKit"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Dart", "Swift", "Kotlin"],
  supportedDatabases: ["PostgreSQL"],
  regions: ["us-east-1", "eu-west-2", "ap-southeast-1"],
  scalingModel: "managed",
  envVarPatterns: ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_JWT_SECRET"],
  secretsSupport: "Supabase dashboard, JWT secrets",
  freeTierAvailable: true,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Less polished UI components than Clerk",
    "Manual JWT refresh handling required",
    "Tied to Supabase ecosystem",
  ],
  knownAdvantages: [
    "Included with Supabase project at no extra cost",
    "Tight PostgreSQL/RLS integration",
    "Open source — self-hostable",
    "30+ OAuth providers",
    "Magic links, OTP, and SSO",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Included with Supabase plan",
    tiers: [
      { tier: "free", monthlyCost: 0,  features: ["50K MAU"], limits: { mau: 50000 } },
      { tier: "pro",  monthlyCost: 25, features: ["100K MAU"], limits: { mau: 100000 } },
    ],
  },
  version: 1,
};

const firebaseAuth: ProviderMetadata = {
  id: "firebase-auth", slug: "firebase-auth", type: "auth",
  name: "Firebase Auth", description: "Google-backed auth with phone, email, and OAuth sign-in for web and mobile.",
  website: "https://firebase.google.com/products/auth", status: "active", logoUrl: "", tags: ["google", "firebase", "mobile", "oauth"],
  supportedFrameworks: ["React", "Angular", "Vue", "React Native", "Flutter"],
  supportedLanguages: ["TypeScript", "JavaScript", "Swift", "Kotlin", "Dart"],
  supportedDatabases: [],
  regions: ["global"],
  scalingModel: "managed",
  envVarPatterns: ["FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_PROJECT_ID"],
  secretsSupport: "Firebase service account JSON",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Google ecosystem lock-in",
    "No organizations/B2B support",
    "SMS auth costs money",
    "Limited custom UI without rebuild",
  ],
  knownAdvantages: [
    "Generous free tier (10K/month SMS)",
    "Excellent mobile SDK",
    "Phone number auth built-in",
    "Anonymous auth for progressive onboarding",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Most auth free",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["Unlimited email/password", "10K SMS/month"], limits: {} },
      { tier: "pro",  monthlyCost: "usage-based", features: ["Beyond free limits"], limits: {} },
    ],
  },
  version: 1,
};

const jwt: ProviderMetadata = {
  id: "jwt", slug: "jwt", type: "auth",
  name: "JWT (DIY)", description: "Self-implemented JSON Web Token authentication without a managed service.",
  website: "https://jwt.io", status: "active", logoUrl: "", tags: ["jwt", "diy", "open-source", "stateless"],
  supportedFrameworks: ["Express", "FastAPI", "Django", "Rails", "Spring", "Laravel"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Java", "Ruby", "PHP", "Rust"],
  supportedDatabases: ["PostgreSQL", "MySQL", "MongoDB", "Redis"],
  regions: ["self-hosted"],
  scalingModel: "self-hosted",
  envVarPatterns: ["JWT_SECRET", "JWT_EXPIRES_IN", "JWT_REFRESH_SECRET"],
  secretsSupport: "Application-managed — store securely in secrets manager",
  freeTierAvailable: true,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Must implement token revocation manually",
    "Must build refresh token rotation",
    "Security is entirely your responsibility",
    "No hosted UI — build everything",
  ],
  knownAdvantages: [
    "Zero cost",
    "Full control over auth flow",
    "No vendor dependency",
    "Works with any infrastructure",
    "Stateless by design",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Free — self-implemented",
    tiers: [
      { tier: "free", monthlyCost: 0, features: ["Self-managed"], limits: {} },
    ],
  },
  version: 1,
};

const betterAuth: ProviderMetadata = {
  id: "better-auth", slug: "better-auth", type: "auth",
  name: "Better Auth", description: "Modern TypeScript-first authentication library with plugins and adapters.",
  website: "https://better-auth.com", status: "beta", logoUrl: "", tags: ["typescript", "open-source", "self-hosted", "plugins"],
  supportedFrameworks: ["Next.js", "Nuxt", "SvelteKit", "Astro", "Hono", "Express"],
  supportedLanguages: ["TypeScript", "JavaScript"],
  supportedDatabases: ["PostgreSQL", "MySQL", "SQLite", "MongoDB"],
  regions: ["self-hosted"],
  scalingModel: "self-hosted",
  envVarPatterns: ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DATABASE_URL"],
  secretsSupport: "Application-managed secret key",
  freeTierAvailable: true,
  customDomainsSupport: true, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Relatively new — smaller community",
    "Self-hosted — ops responsibility",
    "Beta status — breaking changes possible",
  ],
  knownAdvantages: [
    "TypeScript-first design",
    "Plugin system for extensibility",
    "Works with any database via adapters",
    "Organizations, 2FA, SSO plugins",
    "No per-user pricing",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Open source — free",
    tiers: [{ tier: "free", monthlyCost: 0, features: ["Self-hosted", "All features"], limits: {} }],
  },
  version: 1,
};

// ─── AI Providers ─────────────────────────────────────────────────────────────

const openai: ProviderMetadata = {
  id: "openai", slug: "openai", type: "ai",
  name: "OpenAI", description: "Leading AI platform offering GPT-4, o-series reasoning models, DALL-E, Whisper, and embeddings.",
  website: "https://openai.com", status: "active", logoUrl: "", tags: ["gpt", "llm", "embeddings", "vision"],
  supportedFrameworks: ["OpenAI SDK", "LangChain", "LlamaIndex", "Vercel AI SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Java", "C#"],
  supportedDatabases: [],
  regions: ["us-east-1", "eu-west-1", "ap-northeast-1"],
  scalingModel: "managed",
  envVarPatterns: ["OPENAI_API_KEY", "OPENAI_ORG_ID", "OPENAI_BASE_URL"],
  secretsSupport: "API key per organization",
  freeTierAvailable: false,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Rate limits on free/low tiers",
    "Cost can escalate with large context windows",
    "Data sent to OpenAI servers",
    "No on-premise option",
  ],
  knownAdvantages: [
    "Most capable general-purpose LLMs",
    "Excellent function calling",
    "Structured output / JSON mode",
    "Rich ecosystem and documentation",
    "Vision, audio, embeddings in one API",
  ],
  pricing: {
    currency: "USD", freeTier: false, usageBased: true, notes: "$5 trial credit for new accounts",
    tiers: [
      { tier: "starter", monthlyCost: "usage-based", features: ["GPT-4o: $5/1M in, $15/1M out"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["Volume discounts", "SLA", "Private deployment"], limits: {} },
    ],
  },
  version: 1,
};

const gemini: ProviderMetadata = {
  id: "gemini", slug: "gemini", type: "ai",
  name: "Google Gemini", description: "Google's multimodal AI with long context windows and tight Google ecosystem integration.",
  website: "https://ai.google.dev", status: "active", logoUrl: "", tags: ["google", "multimodal", "long-context"],
  supportedFrameworks: ["Google AI SDK", "Vertex AI SDK", "LangChain", "Vercel AI SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Java", "Swift"],
  supportedDatabases: [],
  regions: ["us-central1", "eu-west4", "asia-northeast1"],
  scalingModel: "managed",
  envVarPatterns: ["GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_API_KEY"],
  secretsSupport: "Google Cloud API keys or Vertex AI service accounts",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: true,
  knownLimitations: [
    "Response times can vary",
    "Fewer third-party integrations than OpenAI",
    "Gemini 1.5 Pro rate-limited on free",
  ],
  knownAdvantages: [
    "1M token context window (Gemini 1.5)",
    "Native multimodal (text, image, audio, video, code)",
    "Free tier with generous limits",
    "Excellent price/performance ratio",
    "Google Search grounding",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Free via AI Studio",
    tiers: [
      { tier: "free",    monthlyCost: 0, features: ["Flash: 15 req/min free", "1M context"], limits: {} },
      { tier: "starter", monthlyCost: "usage-based", features: ["Pro: $3.50/1M tokens in"], limits: {} },
    ],
  },
  version: 1,
};

const claude: ProviderMetadata = {
  id: "claude", slug: "claude", type: "ai",
  name: "Anthropic Claude", description: "Safety-focused LLM with excellent reasoning, long context, and code generation.",
  website: "https://anthropic.com", status: "active", logoUrl: "", tags: ["safety", "reasoning", "code", "long-context"],
  supportedFrameworks: ["Anthropic SDK", "LangChain", "LlamaIndex", "Vercel AI SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Java"],
  supportedDatabases: [],
  regions: ["us-east-1", "eu-west-1"],
  scalingModel: "managed",
  envVarPatterns: ["ANTHROPIC_API_KEY", "CLAUDE_API_KEY"],
  secretsSupport: "API key per account",
  freeTierAvailable: false,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "More expensive than some competitors",
    "No image generation",
    "Limited to text/code/reasoning",
    "Rate limits at high volume",
  ],
  knownAdvantages: [
    "Industry-leading reasoning and coding",
    "200K token context (Claude 3)",
    "Low hallucination rate",
    "Excellent instruction following",
    "Constitutional AI safety approach",
  ],
  pricing: {
    currency: "USD", freeTier: false, usageBased: true, notes: "",
    tiers: [
      { tier: "starter",    monthlyCost: "usage-based", features: ["Haiku: $0.25/1M in", "Sonnet: $3/1M in"], limits: {} },
      { tier: "enterprise", monthlyCost: "custom", features: ["Volume discounts", "Priority access"], limits: {} },
    ],
  },
  version: 1,
};

const groq: ProviderMetadata = {
  id: "groq", slug: "groq", type: "ai",
  name: "Groq", description: "Ultra-fast LLM inference on custom LPU hardware — fastest tokens/sec available.",
  website: "https://groq.com", status: "active", logoUrl: "", tags: ["fast", "inference", "open-source-models", "lpu"],
  supportedFrameworks: ["Groq SDK", "OpenAI SDK (compatible)", "LangChain"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python"],
  supportedDatabases: [],
  regions: ["us"],
  scalingModel: "managed",
  envVarPatterns: ["GROQ_API_KEY"],
  secretsSupport: "API key per account",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Limited model selection (open source only)",
    "Rate limits on free tier",
    "No fine-tuning",
    "No embeddings API",
  ],
  knownAdvantages: [
    "Fastest inference in the industry (500+ tokens/sec)",
    "OpenAI-compatible API",
    "Excellent for real-time applications",
    "Free tier with generous limits",
    "Llama 3, Mixtral, Gemma models",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Usage-based per token",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["Rate-limited free tier"], limits: {} },
      { tier: "starter", monthlyCost: "usage-based", features: ["Llama 3: $0.59/1M in"], limits: {} },
    ],
  },
  version: 1,
};

const openrouter: ProviderMetadata = {
  id: "openrouter", slug: "openrouter", type: "ai",
  name: "OpenRouter", description: "Unified API gateway for 100+ LLMs with automatic fallback and routing.",
  website: "https://openrouter.ai", status: "active", logoUrl: "", tags: ["gateway", "multi-model", "routing", "fallback"],
  supportedFrameworks: ["OpenAI SDK (compatible)", "LangChain", "Vercel AI SDK"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python"],
  supportedDatabases: [],
  regions: ["global"],
  scalingModel: "managed",
  envVarPatterns: ["OPENROUTER_API_KEY"],
  secretsSupport: "API key per account",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Adds latency vs direct provider",
    "Pricing markup over direct providers",
    "Reliability depends on underlying providers",
  ],
  knownAdvantages: [
    "Access 100+ models with one API key",
    "Automatic failover between providers",
    "Cost optimization routing",
    "OpenAI-compatible — zero migration",
    "Free models available",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "Pass-through pricing + small markup",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["Free models available"], limits: {} },
      { tier: "starter", monthlyCost: "usage-based", features: ["Pay per token at provider rates"], limits: {} },
    ],
  },
  version: 1,
};

const ollama: ProviderMetadata = {
  id: "ollama", slug: "ollama", type: "ai",
  name: "Ollama", description: "Run open-source LLMs locally with zero data leaving your infrastructure.",
  website: "https://ollama.com", status: "active", logoUrl: "", tags: ["local", "open-source", "privacy", "self-hosted"],
  supportedFrameworks: ["OpenAI SDK (compatible)", "LangChain", "LlamaIndex"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python", "Go", "Ruby"],
  supportedDatabases: [],
  regions: ["self-hosted"],
  scalingModel: "self-hosted",
  envVarPatterns: ["OLLAMA_BASE_URL", "OLLAMA_HOST"],
  secretsSupport: "No external auth required — self-hosted",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: false, monitoringBuiltin: false,
  knownLimitations: [
    "Requires GPU for good performance",
    "Model download and management overhead",
    "Not suitable for production without GPU infra",
    "Smaller models than hosted providers",
  ],
  knownAdvantages: [
    "Zero cost per token",
    "Complete data privacy — runs locally",
    "OpenAI-compatible API",
    "Llama 3, Mistral, Phi, Gemma, etc.",
    "Works offline",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: false, notes: "Free — runs on your hardware",
    tiers: [{ tier: "free", monthlyCost: 0, features: ["Self-hosted", "All models"], limits: {} }],
  },
  version: 1,
};

const deepseek: ProviderMetadata = {
  id: "deepseek", slug: "deepseek", type: "ai",
  name: "DeepSeek", description: "High-performance open-source reasoning models with excellent code generation.",
  website: "https://deepseek.com", status: "active", logoUrl: "", tags: ["reasoning", "code", "open-source", "affordable"],
  supportedFrameworks: ["OpenAI SDK (compatible)", "LangChain"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python"],
  supportedDatabases: [],
  regions: ["global"],
  scalingModel: "managed",
  envVarPatterns: ["DEEPSEEK_API_KEY"],
  secretsSupport: "API key per account",
  freeTierAvailable: false,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Data processed on DeepSeek servers (China-based)",
    "May face regulatory restrictions in some regions",
    "Smaller ecosystem",
    "Rate limits at launch",
  ],
  knownAdvantages: [
    "Extremely affordable (95% cheaper than GPT-4)",
    "Excellent reasoning (DeepSeek-R1)",
    "Strong code generation",
    "Open weights available",
    "OpenAI-compatible API",
  ],
  pricing: {
    currency: "USD", freeTier: false, usageBased: true, notes: "Very competitive pricing",
    tiers: [
      { tier: "starter", monthlyCost: "usage-based", features: ["R1: $0.55/1M in", "V3: $0.27/1M in"], limits: {} },
    ],
  },
  version: 1,
};

const togetherAi: ProviderMetadata = {
  id: "together-ai", slug: "together-ai", type: "ai",
  name: "Together AI", description: "Cloud platform for running open-source AI models with fine-tuning and custom deployment.",
  website: "https://together.ai", status: "active", logoUrl: "", tags: ["open-source", "fine-tuning", "custom-models"],
  supportedFrameworks: ["OpenAI SDK (compatible)", "LangChain", "LlamaIndex"],
  supportedLanguages: ["TypeScript", "JavaScript", "Python"],
  supportedDatabases: [],
  regions: ["us"],
  scalingModel: "managed",
  envVarPatterns: ["TOGETHER_API_KEY"],
  secretsSupport: "API key per account",
  freeTierAvailable: true,
  customDomainsSupport: false, sslSupport: true, monitoringBuiltin: false,
  knownLimitations: [
    "Limited to open-source models",
    "Fine-tuning requires data upload",
    "Smaller community than OpenAI",
  ],
  knownAdvantages: [
    "Fine-tuning on open models",
    "Deploy custom models",
    "Competitive pricing for open models",
    "Parallel inference",
    "OpenAI-compatible API",
  ],
  pricing: {
    currency: "USD", freeTier: true, usageBased: true, notes: "$1 free credit",
    tiers: [
      { tier: "free",    monthlyCost: 0,  features: ["$1 trial credit"], limits: {} },
      { tier: "starter", monthlyCost: "usage-based", features: ["Llama 3: $0.18/1M in"], limits: {} },
    ],
  },
  version: 1,
};

// ─── Registry Export ──────────────────────────────────────────────────────────

export const BUILT_IN_PROVIDERS: ProviderMetadata[] = [
  // Hosting
  vercel, netlify, render, railway, flyio, cloudflarePagesProvider,
  digitaloceanAppPlatform, awsAmplify, azureStaticApps, googleCloudRun,
  // Database
  neon, supabaseDb, mongodbAtlas, planetscale, turso, railwayPostgres,
  // Storage
  cloudinary, awsS3, cloudflareR2, supabaseStorage, firebaseStorage,
  // Auth
  clerk, supabaseAuth, firebaseAuth, jwt, betterAuth,
  // AI
  openai, gemini, claude, groq, openrouter, ollama, deepseek, togetherAi,
];

export const PROVIDERS_BY_ID = new Map<string, ProviderMetadata>(
  BUILT_IN_PROVIDERS.map((p) => [p.id, p])
);

export const PROVIDERS_BY_TYPE = BUILT_IN_PROVIDERS.reduce<Record<string, ProviderMetadata[]>>(
  (acc, p) => {
    (acc[p.type] ??= []).push(p);
    return acc;
  },
  {}
);
