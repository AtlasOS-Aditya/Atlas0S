# Atlas OS — Context Engine

## Purpose

The Context Engine assembles a normalized, provider-agnostic `AIContext` object from the Intelligence Report and Knowledge Graph for each project. It is the single source of truth for all downstream AI decisions and recommendations.

## Architecture

```
IntelligenceReport + KnowledgeGraph
         ↓
   ContextBuilder
         ↓
   ContextValidator  →  completenessScore (0–100)
         ↓
      AIContext
         ↓
   ContextRepository (persisted as JSONB)
   ContextCache       (in-memory TTL: 1h)
```

### Key Files

| File | Responsibility |
|------|----------------|
| `context-builder.ts` | Assembles AIContext from IntelligenceReport + KnowledgeGraph |
| `context-validator.ts` | Validates completeness, produces completenessScore |
| `context-cache.ts` | In-memory TTL cache (1h default) |
| `context-repository.ts` | Drizzle persistence for snapshots and decisions |
| `context-versioning.ts` | Monotonic version numbers per project |
| `context-serializer.ts` | Export to JSON, YAML, or Markdown |

## AIContext Structure

The `AIContext` interface (defined in `types.ts`) includes:

- **Identity**: `id`, `projectId`, `projectName`, `version`, `builtAt`
- **Intelligence Links**: `intelligenceId`, `graphId`
- **Stack**: `projectType`, `languages`, `frameworks`, `databases`, `dependencies`
- **Environment**: `environment` (required/optional vars, example file presence, committed secrets)
- **Build**: `build` (commands, Node version, package manager)
- **Security**: `security` (auth providers, secrets in code, dependency count)
- **Architecture**: `architecture` (monorepo, Docker, config files)
- **Health**: `health` (all scores from IntelligenceReport)
- **Services**: `services` (storage, AI providers)
- **Graph Metrics**: `nodeCount`, `relationshipCount`
- **Validation**: `isValid`, `validationErrors`, `completenessScore`

## Completeness Score

Scored 0–100 based on 10 data presence checks:
1. Languages detected
2. Frameworks detected
3. Build or start command present
4. Package manager identified
5. Dependencies > 0
6. Lock file present
7. Environment documented
8. Health score > 0
9. Auth provider or database detected
10. Knowledge graph linked

A low completeness score reduces decision confidence automatically.

## API

| Method | Returns |
|--------|---------|
| `contextBuilder.build(params)` | `AIContext` |
| `contextValidator.validate(partial)` | `ValidationResult` |
| `contextCache.get(projectId)` | `AIContext \| null` |
| `contextCache.set(projectId, ctx)` | `void` |
| `contextRepository.createContext(data)` | `void` |
| `contextRepository.setContextReady(id, ctx)` | `void` |
| `contextRepository.findLatestContext(projectId)` | `DBRow \| null` |
| `contextSerializer.serialize(ctx, format)` | `string` |

## Extension Points

- **`ContextProvider` interface** (`plugins/interfaces.ts`): Augment AIContext with external data (vulnerability feeds, GitHub metadata, cloud pricing) without modifying the builder.
- **`context-cache.ts` TTL**: Adjust via `new ContextCache(ttlMs)`.
- Implement a custom serializer format by adding a case to `ContextSerializer.serialize`.
