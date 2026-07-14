# Knowledge Graph — Node Types

| Type | Description | Example Labels |
|------|-------------|----------------|
| `Project` | Root node; one per graph | `my-api`, `dashboard-app` |
| `Language` | Programming language detected by extension analysis | `TypeScript`, `Python`, `Go` |
| `Framework` | Web / API / mobile framework | `React`, `Express`, `NestJS` |
| `Package` | npm / PyPI / Cargo package | `react`, `drizzle-orm` |
| `Dependency` | Generic dependency (non-npm) | `libpq`, `openssl` |
| `Database` | Database engine or DBaaS | `PostgreSQL`, `Neon`, `MongoDB` |
| `ORM` | Object-relational / document mapper | `Drizzle`, `Prisma`, `Mongoose` |
| `Authentication` | Auth service or library | `Clerk`, `NextAuth`, `Supabase Auth` |
| `Storage` | File / object storage service | `AWS S3`, `Cloudflare R2` |
| `AIProvider` | AI / LLM provider SDK | `OpenAI`, `Anthropic`, `Groq` |
| `EnvironmentVariable` | Required or optional env var key | `DATABASE_URL`, `STRIPE_SECRET_KEY` |
| `BuildCommand` | Build or dev script | `npm run build`, `vite build` |
| `StartCommand` | Production start script | `node dist/index.js` |
| `Docker` | Docker / container configuration | `Docker` |
| `Configuration` | Config file at project root | `vite.config.ts`, `next.config.js` |
| `Service` | External service or tool | `pnpm`, `Nx`, `TurboRepo` |
| `Directory` | Monorepo app / lib directory | `apps/web`, `packages/ui` |
| `Cloud` | Cloud provider (future use) | `AWS`, `GCP`, `Vercel` |
| `API` | Detected REST / GraphQL API | `REST API`, `GraphQL` |
| `Route` | Individual API route (future use) | `GET /users`, `POST /auth` |
| `File` | Significant individual file (future use) | `Dockerfile`, `schema.prisma` |

## Framework Classification

Framework nodes carry a `category` property:

| Category | Examples |
|----------|----------|
| `frontend` | React, Vue, Angular, Svelte, Preact, Solid |
| `backend` | Express, Fastify, NestJS, Hono, Flask, Django |
| `fullstack` | Next.js, Nuxt, SvelteKit, Remix, Astro |
| `tooling` | Nx, TurboRepo, Vite, Webpack |
