/**
 * ORM / Query Builder Detector
 */
import type { DetectedItem, DetectionContext } from "../types";

const ORM_RULES: Array<{ name: string; deps: string[]; files?: string[] }> = [
  { name: "Drizzle",   deps: ["drizzle-orm"],            files: ["drizzle.config.ts","drizzle.config.js"] },
  { name: "Prisma",    deps: ["@prisma/client","prisma"], files: ["schema.prisma","prisma/schema.prisma"] },
  { name: "TypeORM",   deps: ["typeorm"]                   },
  { name: "Sequelize", deps: ["sequelize"]                 },
  { name: "Mongoose",  deps: ["mongoose"]                  },
  { name: "Knex",      deps: ["knex"]                      },
  { name: "MikroORM",  deps: ["@mikro-orm/core"]           },
  { name: "SQLAlchemy",deps: ["sqlalchemy"]                },
];

export function detectOrms(ctx: DetectionContext): DetectedItem[] {
  const detected: DetectedItem[] = [];
  const seen = new Set<string>();

  for (const rule of ORM_RULES) {
    if (seen.has(rule.name)) continue;

    for (const file of rule.files ?? []) {
      if (ctx.fileNames.has(file) || [...ctx.filePaths].some(p => p.endsWith("/" + file))) {
        detected.push({ name: rule.name, confidence: "high", evidence: file });
        seen.add(rule.name);
        break;
      }
    }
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
