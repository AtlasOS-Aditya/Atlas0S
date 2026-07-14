/**
 * GraphVisualization — interactive React Flow canvas for the Knowledge Graph.
 *
 * Features:
 * - Radial layout computed from node types
 * - Custom node component (type icon + label + colour)
 * - Relationship edges with type labels
 * - Filter by node type (toggle chips)
 * - Zoom / pan / minimap / controls
 * - Click node to show NodeDetailPanel
 * - Dark mode (inherits Atlas dark theme)
 */

import { useCallback, useMemo, useState } from "react"
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type NodeTypes,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { NodeDetailPanel } from "./NodeDetailPanel"
import { NODE_COLORS, NODE_ICONS, HIDDEN_BY_DEFAULT, REL_COLORS } from "./graph-constants"
import type { KnowledgeGraph, GraphNode, NodeType } from "@/types/knowledge-graph"

// ─── Custom node component ────────────────────────────────────────────────────

interface NodeData extends Record<string, unknown> {
  gNode: GraphNode
  isSelected: boolean
}

function AtlasGraphNode({ data }: { data: NodeData }) {
  const { gNode } = data
  const color = NODE_COLORS[gNode.type] ?? "#94A3B8"
  const icon = NODE_ICONS[gNode.type] ?? "◆"

  return (
    <div
      className="rounded-lg border text-center select-none transition-shadow"
      style={{
        background: `${color}18`,
        borderColor: color,
        borderWidth: data.isSelected ? 2 : 1,
        minWidth: 100,
        maxWidth: 140,
        padding: "6px 10px",
        boxShadow: data.isSelected ? `0 0 0 2px ${color}55` : undefined,
      }}
    >
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <div className="text-base mb-0.5" style={{ color }}>{icon}</div>
      <div
        className="text-[11px] font-semibold leading-tight truncate"
        style={{ color }}
        title={gNode.label}
      >
        {gNode.label}
      </div>
      <div
        className="text-[9px] mt-0.5 font-mono uppercase tracking-wider opacity-60"
        style={{ color }}
      >
        {gNode.type}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </div>
  )
}

const NODE_TYPES: NodeTypes = { atlasNode: AtlasGraphNode }

// ─── Layout ───────────────────────────────────────────────────────────────────

const TYPE_ORDER: NodeType[] = [
  "Language", "Framework", "Database", "ORM",
  "Authentication", "Storage", "AIProvider", "Service",
  "BuildCommand", "StartCommand", "Docker", "EnvironmentVariable",
  "Configuration", "Package", "Directory", "Cloud", "API", "Route", "Dependency", "File",
]

function computeLayout(nodes: GraphNode[]): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>()
  const projectNode = nodes.find(n => n.type === "Project")

  if (projectNode) {
    positions.set(projectNode.id, { x: 0, y: 0 })
  }

  const groups = new Map<NodeType, GraphNode[]>()
  for (const node of nodes) {
    if (node.type === "Project") continue
    const bucket = groups.get(node.type) ?? []
    bucket.push(node)
    groups.set(node.type, bucket)
  }

  const presentTypes = [
    ...TYPE_ORDER.filter(t => groups.has(t)),
    ...[...groups.keys()].filter(t => !TYPE_ORDER.includes(t)),
  ]

  presentTypes.forEach((type, typeIdx) => {
    const baseAngle = (2 * Math.PI * typeIdx) / presentTypes.length - Math.PI / 2
    const typeNodes = groups.get(type) ?? []

    typeNodes.forEach((node, nodeIdx) => {
      const spreadFactor = Math.min(0.7, (Math.PI * 1.4) / Math.max(presentTypes.length, 1))
      const nodeAngle =
        baseAngle + spreadFactor * (nodeIdx - (typeNodes.length - 1) / 2) * 0.9
      const radius = typeNodes.length <= 1 ? 280 : 360 + Math.min(typeNodes.length * 10, 80)

      positions.set(node.id, {
        x: radius * Math.cos(nodeAngle),
        y: radius * Math.sin(nodeAngle),
      })
    })
  })

  return positions
}

// ─── Converter ────────────────────────────────────────────────────────────────

function toFlowElements(
  graph: KnowledgeGraph,
  visibleTypes: Set<NodeType>,
  selectedId: string | null,
): { nodes: Node[]; edges: Edge[] } {
  const visibleNodes = graph.nodes.filter(n => visibleTypes.has(n.type))
  const visibleIds = new Set(visibleNodes.map(n => n.id))
  const positions = computeLayout(visibleNodes)

  const nodes: Node[] = visibleNodes.map(gNode => ({
    id: gNode.id,
    type: "atlasNode",
    position: positions.get(gNode.id) ?? { x: 0, y: 0 },
    data: { gNode, isSelected: gNode.id === selectedId } as NodeData,
    draggable: true,
  }))

  const edges: Edge[] = graph.relationships
    .filter(r => visibleIds.has(r.sourceId) && visibleIds.has(r.targetId))
    .map(r => ({
      id: r.id,
      source: r.sourceId,
      target: r.targetId,
      label: r.type,
      labelStyle: { fontSize: 9, fill: "#94A3B8" },
      labelBgStyle: { fill: "#0f172a", fillOpacity: 0.7 },
      style: { stroke: REL_COLORS[r.type] ?? "#475569", strokeWidth: 1.2, opacity: 0.7 },
      animated: r.type === "DEPENDS_ON",
    }))

  return { nodes, edges }
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  graph: KnowledgeGraph
}

export function GraphVisualization({ graph }: Props) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)

  // All unique node types present in graph
  const allTypes = useMemo(
    () => [...new Set(graph.nodes.map(n => n.type))],
    [graph],
  )

  const [hiddenTypes, setHiddenTypes] = useState<Set<NodeType>>(
    () => new Set([...HIDDEN_BY_DEFAULT].filter(t => allTypes.includes(t)) as NodeType[]),
  )

  const visibleTypes = useMemo(
    () => new Set(allTypes.filter(t => !hiddenTypes.has(t))),
    [allTypes, hiddenTypes],
  )

  const { nodes: initNodes, edges: initEdges } = useMemo(
    () => toFlowElements(graph, visibleTypes, selectedNodeId),
    [graph, visibleTypes, selectedNodeId],
  )

  const [nodes, , onNodesChange] = useNodesState(initNodes)
  const [edges, , onEdgesChange] = useEdgesState(initEdges)

  // Re-sync nodes/edges when graph or filters change
  const { nodes: syncNodes, edges: syncEdges } = useMemo(
    () => toFlowElements(graph, visibleTypes, selectedNodeId),
    [graph, visibleTypes, selectedNodeId],
  )

  const selectedNode = useMemo(
    () => (selectedNodeId ? graph.nodes.find(n => n.id === selectedNodeId) ?? null : null),
    [selectedNodeId, graph],
  )

  const handleNodeClick = useCallback((_evt: React.MouseEvent, node: Node) => {
    const data = node.data as NodeData
    setSelectedNodeId(prev => (prev === data.gNode.id ? null : data.gNode.id))
  }, [])

  const toggleType = (type: NodeType) => {
    if (type === "Project") return // project node always visible
    setHiddenTypes(prev => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  return (
    <div className="flex flex-col h-full min-h-[600px]">
      {/* Type filter chips */}
      <div className="border-b border-border overflow-x-auto">
        <div className="flex gap-1.5 px-3 py-2 min-w-max">
          {allTypes.map(type => {
            const color = NODE_COLORS[type] ?? "#94A3B8"
            const hidden = hiddenTypes.has(type)
            return (
              <button
                key={type}
                onClick={() => toggleType(type)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border transition-opacity shrink-0"
                style={{
                  borderColor: color,
                  color: hidden ? "#475569" : color,
                  background: hidden ? "transparent" : `${color}18`,
                  opacity: type === "Project" ? 0.5 : 1,
                  cursor: type === "Project" ? "default" : "pointer",
                }}
              >
                <span>{NODE_ICONS[type]}</span>
                <span>{type}</span>
                <span className="opacity-60">
                  ({graph.nodes.filter(n => n.type === type).length})
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Graph canvas + detail panel */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 relative">
          <ReactFlow
            nodes={syncNodes}
            edges={syncEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={NODE_TYPES}
            onNodeClick={handleNodeClick}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.2}
            maxZoom={2}
            defaultEdgeOptions={{ type: "smoothstep" }}
            colorMode="dark"
            proOptions={{ hideAttribution: true }}
          >
            <Controls
              className="!bg-card !border-border !rounded-lg"
              showInteractive={false}
            />
            <MiniMap
              nodeColor={node => {
                const data = node.data as NodeData
                return NODE_COLORS[data.gNode.type] ?? "#94A3B8"
              }}
              maskColor="rgba(15,23,42,0.8)"
              className="!bg-card !border-border !rounded-lg"
            />
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1}
              color="#1e293b"
            />
          </ReactFlow>
        </div>

        {selectedNode && (
          <NodeDetailPanel
            node={selectedNode}
            graph={graph}
            onClose={() => setSelectedNodeId(null)}
          />
        )}
      </div>
    </div>
  )
}
