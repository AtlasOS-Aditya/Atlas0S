import { useState } from "react"
import { useListProjects, useCreateProject, getListProjectsQueryKey } from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Link, useLocation } from "wouter"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { formatBytes, formatDate } from "@/lib/utils"
import { Box, Plus, Search, Archive, FolderArchive } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"

export default function Projects() {
  const [, setLocation] = useLocation()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [createName, setCreateName] = useState("")
  const [createDesc, setCreateDesc] = useState("")

  const { data, isLoading } = useListProjects({ limit: 50, status: "all" })
  const createMutation = useCreateProject()

  const projects = data?.items || []
  const filtered = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!createName.trim()) return
    
    createMutation.mutate({ data: { name: createName, description: createDesc } }, {
      onSuccess: (newProj) => {
        toast.success("Project created")
        setIsCreateOpen(false)
        setCreateName("")
        setCreateDesc("")
        queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() })
        setLocation(`/projects/${newProj.id}`)
      },
      onError: (err) => {
        toast.error(`Failed to create project: ${err.message || 'Unknown error'}`)
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects Repository</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage and inspect system projects.</p>
        </div>
        
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              New Project
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Initialize Project</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label htmlFor="name">Project Identifier</Label>
                <Input id="name" value={createName} onChange={e => setCreateName(e.target.value)} placeholder="PROJ-001" autoFocus />
              </div>
              <div className="space-y-2">
                <Label htmlFor="desc">Description</Label>
                <Input id="desc" value={createDesc} onChange={e => setCreateDesc(e.target.value)} placeholder="Optional description..." />
              </div>
              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={createMutation.isPending || !createName.trim()}>
                  {createMutation.isPending ? "Creating..." : "Initialize"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search projects..." 
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>PROJECT</TableHead>
              <TableHead>STATUS</TableHead>
              <TableHead>STORAGE</TableHead>
              <TableHead>FILES</TableHead>
              <TableHead>UPDATED</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                  No projects found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((project) => (
                <TableRow 
                  key={project.id} 
                  className="cursor-pointer hover:bg-muted/50 group"
                  onClick={() => setLocation(`/projects/${project.id}`)}
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {project.status === "archived" ? (
                        <FolderArchive className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Box className="h-4 w-4 text-primary" />
                      )}
                      <div>
                        <div className="font-medium group-hover:text-primary transition-colors">
                          {project.name}
                        </div>
                        {project.description && (
                          <div className="text-xs text-muted-foreground truncate max-w-[250px]">
                            {project.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {project.status === "active" ? (
                      <Badge variant="success">ACTIVE</Badge>
                    ) : (
                      <Badge variant="warning">ARCHIVED</Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {formatBytes(project.storageUsedBytes)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {project.fileCount}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(project.updatedAt)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}
