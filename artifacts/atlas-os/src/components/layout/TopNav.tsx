import { Bell, Search, User } from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"

export function TopNav() {
  const { theme, setTheme } = useTheme()

  return (
    <header className="h-14 border-b bg-background flex items-center justify-between px-4 sticky top-0 z-10">
      <div className="flex items-center gap-4 flex-1">
        <div className="relative w-96 hidden md:block">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search projects, files..."
            className="h-8 w-full rounded-md border border-input bg-muted/50 pl-9 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>
      
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? (
            <span className="text-xs font-mono border rounded px-1.5 py-0.5">LGT</span>
          ) : (
            <span className="text-xs font-mono border rounded px-1.5 py-0.5">DRK</span>
          )}
        </Button>
        <Button variant="ghost" size="icon" className="text-muted-foreground">
          <Bell className="h-4 w-4" />
        </Button>
        <div className="h-8 w-8 rounded bg-primary/10 flex items-center justify-center border border-primary/20 ml-2">
          <User className="h-4 w-4 text-primary" />
        </div>
      </div>
    </header>
  )
}
