/**
 * NodeDetailPanel — slide-in side panel showing details for a selected graph node.
 */

import { X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { NODE_COLORS, NODE_ICONS } from "./graph-constants"
import type { GraphNode, GraphRelationship, KnowledgeGraph } from "@/types/knowledge-graph"

interface Props {
  node: GraphNode
  graph: KnowledgeGraph
  onClose: () => void
}

export function NodeDetailPanel({ node, graph, onClose }: Props) {
  const color = NODE_COLORS[node.type] ?? "#94A3B8"
  const icon = NODE_ICONS[node.type] ?? "◆"

  // Find connected nodes and their relationships
  const outgoing = graph.relationships.filter(r => r.sourceId === node.id)
  const incoming = graph.relationships.filter(r => r.targetId === node.id)

  function getNode(id: string): GraphNode | undefined {
    return graph.nodes.find(n => n.id === id)
  }

  const props = Object.entries(node.properties).filter(
    ([, v]) => v !== undefined && v !== null && v !== "",
  )

  return (
    <div className="w-72 border-l border-border bg-card flex flex-col h-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-border"
        style={{ borderLeftColor: color, borderLeftWidth: 3 }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-lg" style={{ color }}>{icon}</span>
          <div className="min-w-0">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{node.type}</p>
            <p className="text-sm font-semibold truncate" title={node.label}>{node.label}</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {/* Properties */}
          {props.length > 0 && (
            <section>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Properties</p>
              <div className="space-y-1.5">
                {props.map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2 text-sm">
                    <span className="text-muted-foreground shrink-0">{key}</span>
                    <span className="text-right font-mono text-xs truncate" title={String(value)}>
                      {typeof value === "boolean"
                        ? (value ? "true" : "false")
                        : String(value)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Outgoing relationships */}
          {outgoing.length > 0 && (
            <section>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                Outgoing ({outgoing.length})
              </p>
              <div className="space-y-1.5">
                {outgoing.map(rel => {
                  const target = getNode(rel.targetId)
                  if (!target) return null
                  const tc = NODE_COLORS[target.type] ?? "#94A3B8"
                  return (
                    <div key={rel.id} className="flex items-center gap-2 text-xs">
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] px-1 py-0 shrink-0"
                        style={{ borderColor: tc, color: tc }}
                      >
                        {rel.type}
                      </Badge>
                      <span className="truncate text-muted-foreground" title={target.label}>
                        {target.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* Incoming relationships */}
          {incoming.length > 0 && (
            <section>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                Incoming ({incoming.length})
              </p>
              <div className="space-y-1.5">
                {incoming.map(rel => {
                  const source = getNode(rel.sourceId)
                  if (!source) return null
                  const sc = NODE_COLORS[source.type] ?? "#94A3B8"
                  return (
                    <div key={rel.id} className="flex items-center gap-2 text-xs">
                      <Badge
                        variant="outline"
                        className="font-mono text-[10px] px-1 py-0 shrink-0"
                        style={{ borderColor: sc, color: sc }}
                      >
                        {rel.type}
                      </Badge>
                      <span className="truncate text-muted-foreground" title={source.label}>
                        {source.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
