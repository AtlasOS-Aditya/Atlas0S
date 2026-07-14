# Knowledge Graph — Relationship Types

| Type | Meaning | Common Usage |
|------|---------|--------------|
| `USES` | Source actively uses target | `Project → USES → Framework` |
| `DEPENDS_ON` | Source declares target as a dependency | `Project → DEPENDS_ON → Package` |
| `CONTAINS` | Source structurally contains target | `Project → CONTAINS → Configuration` |
| `GENERATES` | Source produces target as output (future use) | `Build → GENERATES → Artifact` |
| `CONNECTS_TO` | Source connects to target at runtime | `ORM → CONNECTS_TO → Database` |
| `IMPORTS` | Source imports target module (future use) | `File → IMPORTS → Package` |
| `CALLS` | Source calls target at runtime (future use) | `Service → CALLS → API` |
| `EXPOSES` | Source exposes target as an interface (future use) | `Backend → EXPOSES → Route` |
| `IMPLEMENTS` | Source implements target contract (future use) | `Framework → IMPLEMENTS → Interface` |
| `EXTENDS` | Source extends target (future use) | `Class → EXTENDS → BaseClass` |
| `REFERENCES` | Source references target by name | `Project → REFERENCES → EnvironmentVariable` |

## Queryable Patterns

```
# Find all frameworks used
Project → USES → Framework

# Find database + ORM chain
Project → USES → ORM → CONNECTS_TO → Database

# Find all environment variables
Project → REFERENCES → EnvironmentVariable

# Find monorepo structure
Project → CONTAINS → Directory[role=app]
```
