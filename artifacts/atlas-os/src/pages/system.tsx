import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Activity, Database, HardDrive, Server, Cpu, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "")

interface ServiceStatus {
  name: string
  status: "operational" | "degraded" | "down"
  latencyMs?: number | null
}

interface PlatformStatus {
  status: string
  services: ServiceStatus[]
  uptime: number
  lastCheckedAt: string
}

interface DashboardStats {
  totalProjects: number
  activeProjects: number
  archivedProjects: number
  totalStorageBytes: number
  totalFiles: number
  totalUploads: number
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, "success" | "warning" | "destructive" | "outline"> = {
    operational: "success",
    degraded: "warning",
    down: "destructive",
  }
  return <Badge variant={map[status] ?? "outline"}>{status.toUpperCase()}</Badge>
}

export default function SystemPage() {
  const [platform, setPlatform] = useState<PlatformStatus | null>(null)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    Promise.all([
      fetch(`${BASE}/api/v1/platform/status`).then(r => r.json()).then(j => j as { status: string; data: PlatformStatus }),
      fetch(`${BASE}/api/v1/dashboard/stats`).then(r => r.json()).then(j => j as DashboardStats),
    ]).then(([pRes, sRes]) => {
      // platform/status returns top-level fields
      setPlatform(pRes as unknown as PlatformStatus)
      setStats(sRes as unknown as DashboardStats)
    }).catch(console.error).finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const overallStatus = platform?.status ?? "unknown"

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">System Status</h1>
          <p className="text-sm text-muted-foreground">Platform health, services, and resource utilization.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Overall status */}
      <Card>
        <CardContent className="p-6 flex items-center gap-4">
          <div className={`w-3 h-3 rounded-full ${overallStatus === "operational" ? "bg-emerald-500" : "bg-yellow-500"}`} />
          <div className="flex-1">
            <p className="font-mono text-sm font-medium">ATLAS OS — {overallStatus.toUpperCase()}</p>
            {platform?.lastCheckedAt && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Last checked: {new Date(platform.lastCheckedAt).toLocaleString()}
              </p>
            )}
          </div>
          <StatusBadge status={overallStatus} />
        </CardContent>
      </Card>

      {/* Services */}
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-xs font-mono text-muted-foreground tracking-wider">SERVICES</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2">
          {platform?.services?.map(svc => (
            <div key={svc.name} className="flex items-center justify-between py-2 border-b border-border/40 last:border-0">
              <div className="flex items-center gap-3">
                {svc.name === "API Server" ? <Server className="w-4 h-4 text-muted-foreground" /> :
                 svc.name === "Database" ? <Database className="w-4 h-4 text-muted-foreground" /> :
                 <HardDrive className="w-4 h-4 text-muted-foreground" />}
                <span className="text-sm font-medium">{svc.name}</span>
              </div>
              <div className="flex items-center gap-3">
                {svc.latencyMs != null && (
                  <span className="text-xs font-mono text-muted-foreground">{svc.latencyMs}ms</span>
                )}
                <StatusBadge status={svc.status} />
              </div>
            </div>
          )) ?? (
            <p className="text-sm text-muted-foreground">Loading services…</p>
          )}
        </CardContent>
      </Card>

      {/* Resource stats */}
      {stats && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5" /> PROJECTS
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-1">
              <p className="text-2xl font-bold font-mono">{stats.totalProjects}</p>
              <p className="text-xs text-muted-foreground">{stats.activeProjects} active · {stats.archivedProjects} archived</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                <HardDrive className="w-3.5 h-3.5" /> STORAGE
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-1">
              <p className="text-2xl font-bold font-mono">{formatBytes(stats.totalStorageBytes)}</p>
              <p className="text-xs text-muted-foreground">{stats.totalFiles} total files</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-xs font-mono text-muted-foreground flex items-center gap-2">
                <Activity className="w-3.5 h-3.5" /> UPLOADS
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-1">
              <p className="text-2xl font-bold font-mono">{stats.totalUploads}</p>
              <p className="text-xs text-muted-foreground">ZIP archives processed</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Version info */}
      <Card className="border-border/40 bg-card/30">
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs">
            <div>
              <p className="text-muted-foreground mb-1">VERSION</p>
              <p>v1.0.0</p>
            </div>
            <div>
              <p className="text-muted-foreground mb-1">ENVIRONMENT</p>
              <p>{import.meta.env.MODE}</p>
            </div>
            <div>
              <p className="text-muted-foreground mb-1">MISSIONS</p>
              <p>M-001 → M-011</p>
            </div>
            <div>
              <p className="text-muted-foreground mb-1">NETWORK</p>
              <p>SECURE_NET</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
