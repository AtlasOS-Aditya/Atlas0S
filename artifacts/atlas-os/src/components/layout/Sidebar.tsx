import { Link, useLocation } from "wouter"
import { Activity, Box, Settings, Database, GitBranch, Cpu, Rocket, Map, Shield, FolderGit2, Play } from "lucide-react"
import { cn } from "@/lib/utils"

const navItems = [
  { href: "/", label: "Dashboard", icon: Activity },
  { href: "/projects", label: "Projects", icon: Box },
  { href: "/workflows", label: "Workflows", icon: GitBranch },
  { href: "/providers", label: "Providers", icon: Cpu },
  { href: "/deployment", label: "Deployment", icon: Rocket },
  { href: "/deployment-plan", label: "Plan", icon: Map },
  { href: "/deploy", label: "Deploy", icon: Play },
  { href: "/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/vault", label: "Vault", icon: Shield },
  { href: "/settings", label: "System", icon: Settings },
]

export function Sidebar() {
  const [location] = useLocation()

  return (
    <aside className="w-64 border-r bg-sidebar text-sidebar-foreground flex flex-col h-full flex-shrink-0">
      <div className="h-14 flex items-center px-4 border-b">
        <Database className="w-5 h-5 text-primary mr-2" />
        <span className="font-semibold text-sm tracking-wide">ATLAS_OS</span>
      </div>
      <div className="flex-1 py-4 overflow-y-auto">
        <nav className="space-y-1 px-2">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href))
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
                )}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </div>
      <div className="p-4 border-t text-xs text-sidebar-foreground/50 font-mono">
        v1.0.0 / SECURE_NET
      </div>
    </aside>
  )
}
