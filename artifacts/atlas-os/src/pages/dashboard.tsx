import { useGetDashboardStats, useGetRecentActivity, useGetPlatformStatus } from "@workspace/api-client-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { formatBytes, formatDate } from "@/lib/utils"
import { Box, HardDrive, UploadCloud, Activity, AlertCircle, CheckCircle2 } from "lucide-react"

export default function Dashboard() {
  const { data: stats, isLoading: isLoadingStats } = useGetDashboardStats()
  const { data: activity, isLoading: isLoadingActivity } = useGetRecentActivity({ limit: 10 })
  const { data: status, isLoading: isLoadingStatus } = useGetPlatformStatus()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">System Overview</h1>
        {isLoadingStatus ? (
          <Skeleton className="h-6 w-32" />
        ) : status ? (
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="text-muted-foreground">STATUS:</span>
            {status.status === "operational" ? (
              <span className="text-emerald-500 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> OPERATIONAL</span>
            ) : status.status === "degraded" ? (
              <span className="text-amber-500 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> DEGRADED</span>
            ) : (
              <span className="text-destructive flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> DOWN</span>
            )}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard 
          title="Total Projects" 
          value={stats?.totalProjects} 
          icon={Box} 
          subtitle={`${stats?.activeProjects} Active / ${stats?.archivedProjects} Archived`}
          loading={isLoadingStats} 
        />
        <StatCard 
          title="Storage Utilized" 
          value={stats ? formatBytes(stats.totalStorageBytes) : undefined} 
          icon={HardDrive} 
          subtitle={`${stats?.totalFiles} Total Files`}
          loading={isLoadingStats} 
        />
        <StatCard 
          title="Total Uploads" 
          value={stats?.totalUploads} 
          icon={UploadCloud} 
          subtitle={`${stats?.uploadsThisWeek} this week`}
          loading={isLoadingStats} 
        />
        <StatCard 
          title="Projects This Week" 
          value={stats?.projectsThisWeek} 
          icon={Activity} 
          subtitle="New creations"
          loading={isLoadingStats} 
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle className="text-sm font-mono tracking-wider text-muted-foreground">RECENT_ACTIVITY</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingActivity ? (
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              </div>
            ) : activity?.items.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-8">No recent activity.</div>
            ) : (
              <div className="space-y-4">
                {activity?.items.map((item) => (
                  <div key={item.id} className="flex gap-4 items-start text-sm">
                    <div className="w-2 h-2 mt-1.5 rounded-full bg-primary/50 shrink-0" />
                    <div className="flex-1 space-y-1">
                      <p className="text-foreground">
                        <span className="font-medium">{item.projectName}</span>: {item.description}
                      </p>
                      <p className="text-xs text-muted-foreground font-mono">{formatDate(item.createdAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-1">
          <CardHeader>
            <CardTitle className="text-sm font-mono tracking-wider text-muted-foreground">SERVICES_STATUS</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoadingStatus ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
              </div>
            ) : status?.services ? (
              <div className="space-y-3">
                {status.services.map((svc) => (
                  <div key={svc.name} className="flex items-center justify-between p-3 rounded bg-muted/30 border border-border/50">
                    <span className="text-sm font-medium">{svc.name}</span>
                    <div className="flex items-center gap-3">
                      {svc.latencyMs && <span className="text-xs font-mono text-muted-foreground">{svc.latencyMs}ms</span>}
                      {svc.status === 'operational' ? (
                        <Badge variant="success">OK</Badge>
                      ) : svc.status === 'degraded' ? (
                        <Badge variant="warning">WARN</Badge>
                      ) : (
                        <Badge variant="destructive">ERR</Badge>
                      )}
                    </div>
                  </div>
                ))}
                <div className="mt-4 pt-4 border-t flex justify-between text-xs text-muted-foreground font-mono">
                  <span>UPTIME: {(status.uptime / 3600).toFixed(1)}h</span>
                  <span>LAST_CHECK: {new Date(status.lastCheckedAt).toLocaleTimeString()}</span>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Badge({ variant, children }: { variant: 'success' | 'warning' | 'destructive', children: React.ReactNode }) {
  const v = {
    success: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    warning: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    destructive: 'bg-destructive/10 text-destructive border-destructive/20',
  }
  return (
    <span className={`px-2 py-0.5 text-xs font-mono font-medium rounded border ${v[variant]}`}>
      {children}
    </span>
  )
}

function StatCard({ title, value, icon: Icon, subtitle, loading }: any) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground/50" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24 mb-1" />
        ) : (
          <div className="text-2xl font-bold">{value}</div>
        )}
        {loading ? (
          <Skeleton className="h-4 w-32 mt-1" />
        ) : (
          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        )}
      </CardContent>
    </Card>
  )
}
