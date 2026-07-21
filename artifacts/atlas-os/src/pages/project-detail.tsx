import { useParams, Link, useLocation } from "wouter"
import { useGetProject, useGetProjectFiles, useGetProjectHistory, useArchiveProject, useUnarchiveProject, useDeleteProject, getGetProjectQueryKey } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatBytes, formatDate } from "@/lib/utils"
import { Box, HardDrive, UploadCloud, Folder, File, FileText, ChevronRight, Activity, Trash2, Archive, ArchiveRestore } from "lucide-react"
import { toast } from "sonner"
import { IntelligencePanel } from "@/components/intelligence/IntelligencePanel"
import { KnowledgeGraphPanel } from "@/components/knowledge-graph/KnowledgeGraphPanel"
import { DecisionDashboard } from "@/components/ai-engine/DecisionDashboard"
import { StructuredPlanView } from "@/components/deployment-plan/StructuredPlanView"
import { WebhookSetupCard } from "@/components/repositories/WebhookSetupCard"
import { useProjectSettings } from "@/hooks/use-repositories"
interface FileNode { name: string; path: string; type: "file" | "directory"; extension?: string | null; sizeBytes?: number | null; children?: FileNode[] | null }

export default function ProjectDetail() {
  const { id } = useParams()
  const [, setLocation] = useLocation()
  const queryClient = useQueryClient()

  if (!id) return null

  const { data: project, isLoading: isProjectLoading } = useGetProject(id, { query: { enabled: !!id, queryKey: getGetProjectQueryKey(id) } })
  const { data: files, isLoading: isFilesLoading } = useGetProjectFiles(id)
  const { data: history, isLoading: isHistoryLoading } = useGetProjectHistory(id)

  const archiveMutation = useArchiveProject()
  const unarchiveMutation = useUnarchiveProject()
  const deleteMutation = useDeleteProject()

  const { data: projectSettings } = useProjectSettings(id)

  const handleArchiveToggle = () => {
    if (project?.status === "active") {
      archiveMutation.mutate({ id }, {
        onSuccess: () => {
          toast.success("Project archived")
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(id) })
        }
      })
    } else {
      unarchiveMutation.mutate({ id }, {
        onSuccess: () => {
          toast.success("Project restored")
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(id) })
        }
      })
    }
  }

  const handleDelete = () => {
    if (window.confirm("WARNING: This will permanently delete the project and all files. Proceed?")) {
      deleteMutation.mutate({ id }, {
        onSuccess: () => {
          toast.success("Project deleted")
          setLocation("/projects")
        }
      })
    }
  }

  if (isProjectLoading) {
    return <div className="space-y-6"><Skeleton className="h-20 w-full" /><Skeleton className="h-[400px] w-full" /></div>
  }

  if (!project) {
    return <div className="text-center py-12 text-muted-foreground">Project not found</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
            {project.status === "active" ? (
              <Badge variant="success">ACTIVE</Badge>
            ) : (
              <Badge variant="warning">ARCHIVED</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{project.description || "No description provided."}</p>
          <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground pt-2">
            <span>ID: {project.id}</span>
            <span>CREATED: {formatDate(project.createdAt)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`/projects/${id}/upload`}>
              <UploadCloud className="w-4 h-4 mr-2" />
              Upload Files
            </Link>
          </Button>
          <Button 
            variant="outline" 
            onClick={handleArchiveToggle}
            disabled={archiveMutation.isPending || unarchiveMutation.isPending}
          >
            {project.status === "active" ? (
              <><Archive className="w-4 h-4 mr-2" /> Archive</>
            ) : (
              <><ArchiveRestore className="w-4 h-4 mr-2" /> Restore</>
            )}
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleteMutation.isPending}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="p-4 pb-2"><CardTitle className="text-xs text-muted-foreground">STORAGE USED</CardTitle></CardHeader>
          <CardContent className="p-4 pt-0 font-mono text-lg">{formatBytes(project.storageUsedBytes)}</CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-2"><CardTitle className="text-xs text-muted-foreground">FILES</CardTitle></CardHeader>
          <CardContent className="p-4 pt-0 font-mono text-lg">{project.fileCount}</CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-2"><CardTitle className="text-xs text-muted-foreground">FOLDERS</CardTitle></CardHeader>
          <CardContent className="p-4 pt-0 font-mono text-lg">{project.folderCount}</CardContent>
        </Card>
        <Card>
          <CardHeader className="p-4 pb-2"><CardTitle className="text-xs text-muted-foreground">TOTAL UPLOADS</CardTitle></CardHeader>
          <CardContent className="p-4 pt-0 font-mono text-lg">{project.uploadCount}</CardContent>
        </Card>
      </div>

      <Tabs defaultValue="intelligence" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none bg-transparent h-auto p-0">
          <TabsTrigger value="intelligence" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Intelligence
          </TabsTrigger>
          <TabsTrigger value="graph" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Knowledge Graph
          </TabsTrigger>
          <TabsTrigger value="decisions" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Decisions
          </TabsTrigger>
          <TabsTrigger value="deploy-plan" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Deploy Plan
          </TabsTrigger>
          <TabsTrigger value="files" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            File Tree
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Event Log
          </TabsTrigger>
          <TabsTrigger value="settings" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent py-3 px-4 text-xs font-mono uppercase tracking-wider">
            Settings
          </TabsTrigger>
        </TabsList>
        <div className="pt-4">
          <TabsContent value="intelligence" className="mt-0 outline-none">
            <IntelligencePanel projectId={id} />
          </TabsContent>
          <TabsContent value="graph" className="mt-0 outline-none">
            <KnowledgeGraphPanel projectId={id} />
          </TabsContent>
          <TabsContent value="decisions" className="mt-0 outline-none">
            <DecisionDashboard projectId={id} />
          </TabsContent>
          <TabsContent value="deploy-plan" className="mt-0 outline-none">
            <StructuredPlanView projectId={id} />
          </TabsContent>
          <TabsContent value="files" className="mt-0 outline-none">
            <Card className="border-muted bg-card/50">
              <CardContent className="p-0">
                {isFilesLoading ? (
                  <div className="p-6 space-y-2">
                    <Skeleton className="h-6 w-1/3" />
                    <Skeleton className="h-6 w-1/4 ml-4" />
                    <Skeleton className="h-6 w-1/4 ml-4" />
                  </div>
                ) : files?.nodes && files.nodes.length > 0 ? (
                  <div className="p-2 font-mono text-sm">
                    {sortNodes(files.nodes).map((node, i) => (
                      <FileTreeNode key={i} node={node} depth={0} />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <Folder className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
                    <p>No files uploaded yet.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="history" className="mt-0 outline-none">
            <Card className="border-muted bg-card/50">
              <CardContent className="p-6">
                {isHistoryLoading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : history?.items && history.items.length > 0 ? (
                  <div className="space-y-6">
                    {history.items.map((entry) => (
                      <div key={entry.id} className="flex gap-4 relative">
                        <div className="w-8 h-8 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 z-10">
                          <Activity className="w-4 h-4 text-primary" />
                        </div>
                        <div className="flex-1 pb-6 border-b border-border/50 last:border-0 last:pb-0">
                          <div className="flex justify-between items-start mb-1">
                            <p className="font-medium text-sm">{entry.action.toUpperCase()}</p>
                            <span className="text-xs font-mono text-muted-foreground">{formatDate(entry.createdAt)}</span>
                          </div>
                          <p className="text-sm text-muted-foreground">{entry.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground text-sm">No events recorded.</div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="settings" className="mt-0 outline-none">
            <div className="space-y-4">
              <WebhookSetupCard repository={projectSettings?.repository ?? null} />
            </div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

// BUG-013: sort file tree so source dirs appear first and internal/hidden
// folders (.git, node_modules, etc.) are pushed to the bottom.
const INTERNAL_DIRS = new Set([
  ".git", ".svn", ".hg",
  "node_modules", ".pnpm",
  ".nx", ".turbo", ".cache",
  ".local", ".config",
  "__MACOSX", ".DS_Store",
  ".github", ".gitlab",
])

const SOURCE_DIRS = new Set([
  "src", "app", "apps", "packages", "lib", "libs",
  "components", "pages", "public", "assets", "static",
  "frontend", "backend", "server", "client", "web", "api",
])

function sortNodes(nodes: FileNode[]): FileNode[] {
  return [...nodes].sort((a, b) => {
    const aName = a.name.toLowerCase()
    const bName = b.name.toLowerCase()

    // Directories before files
    if (a.type !== b.type) return a.type === "directory" ? -1 : 1

    // Internal / hidden last (hidden = starts with ".", or in INTERNAL_DIRS)
    const aInternal = INTERNAL_DIRS.has(a.name) || a.name.startsWith(".")
    const bInternal = INTERNAL_DIRS.has(b.name) || b.name.startsWith(".")
    if (aInternal !== bInternal) return aInternal ? 1 : -1

    // Well-known source dirs first
    const aSrc = SOURCE_DIRS.has(aName)
    const bSrc = SOURCE_DIRS.has(bName)
    if (aSrc !== bSrc) return aSrc ? -1 : 1

    // Alphabetical for everything else
    return aName.localeCompare(bName)
  })
}

function FileTreeNode({ node, depth }: { node: FileNode, depth: number }) {
  return (
    <div>
      <div 
        className="flex items-center py-1.5 px-2 hover:bg-muted/50 rounded cursor-default group"
        style={{ paddingLeft: `${depth * 1.5 + 0.5}rem` }}
      >
        {node.type === 'directory' ? (
          <Folder className="w-4 h-4 mr-2 text-primary/80" />
        ) : (
          <FileText className="w-4 h-4 mr-2 text-muted-foreground" />
        )}
        <span className="flex-1 truncate">{node.name}</span>
        {node.sizeBytes !== undefined && node.sizeBytes !== null && (
          <span className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
            {formatBytes(node.sizeBytes)}
          </span>
        )}
      </div>
      {sortNodes(node.children ?? []).map((child, i) => (
        <FileTreeNode key={i} node={child} depth={depth + 1} />
      ))}
    </div>
  )
}
