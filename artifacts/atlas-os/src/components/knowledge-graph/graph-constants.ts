/**
 * Shared visual constants for Knowledge Graph nodes.
 * Centralised so NodeDetailPanel and GraphVisualization stay consistent.
 */

import type { NodeType } from "@/types/knowledge-graph"

export const NODE_COLORS: Record<NodeType, string> = {
  Project:             "#F97316", // orange (Atlas accent)
  Language:            "#3B82F6", // blue
  Framework:           "#8B5CF6", // purple
  Database:            "#EF4444", // red
  ORM:                 "#F59E0B", // amber
  Authentication:      "#10B981", // emerald
  Storage:             "#06B6D4", // cyan
  AIProvider:          "#6366F1", // indigo
  EnvironmentVariable: "#EAB308", // yellow
  BuildCommand:        "#84CC16", // lime
  StartCommand:        "#22C55E", // green
  Docker:              "#60A5FA", // light-blue
  Configuration:       "#94A3B8", // slate
  Package:             "#64748B", // dark-slate
  Dependency:          "#475569", // darker-slate
  Service:             "#059669", // dark-emerald
  Cloud:               "#7C3AED", // violet
  API:                 "#EC4899", // pink
  Route:               "#F43F5E", // rose
  Directory:           "#78716C", // stone
  File:                "#A8A29E", // light-stone
}

export const NODE_ICONS: Record<NodeType, string> = {
  Project:             "◎",
  Language:            "⌨",
  Framework:           "⬡",
  Database:            "⬣",
  ORM:                 "⇄",
  Authentication:      "⚿",
  Storage:             "⬤",
  AIProvider:          "✦",
  EnvironmentVariable: "⚙",
  BuildCommand:        "▶",
  StartCommand:        "▸",
  Docker:              "⊡",
  Configuration:       "≡",
  Package:             "⬡",
  Dependency:          "◈",
  Service:             "⊙",
  Cloud:               "☁",
  API:                 "⇌",
  Route:               "→",
  Directory:           "▤",
  File:                "▪",
}

/** Node types that are hidden by default (too noisy) */
export const HIDDEN_BY_DEFAULT = new Set<NodeType>(["Package", "Configuration", "File"])

/** Relationship edge colours */
export const REL_COLORS: Record<string, string> = {
  USES:         "#8B5CF6",
  DEPENDS_ON:   "#64748B",
  CONTAINS:     "#F97316",
  GENERATES:    "#10B981",
  CONNECTS_TO:  "#3B82F6",
  IMPORTS:      "#06B6D4",
  CALLS:        "#EC4899",
  EXPOSES:      "#EAB308",
  IMPLEMENTS:   "#22C55E",
  EXTENDS:      "#F59E0B",
  REFERENCES:   "#94A3B8",
}
