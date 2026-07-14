export function NotFound() {
  return (
    <div className="h-[60vh] flex flex-col items-center justify-center text-center space-y-4">
      <div className="text-destructive font-mono text-6xl font-bold tracking-tighter">404</div>
      <h2 className="text-2xl font-semibold tracking-tight">Sector Not Found</h2>
      <p className="text-muted-foreground max-w-[400px]">
        The requested coordinate is outside the mapped territory.
        Return to known space or check your telemetry.
      </p>
    </div>
  )
}

export default NotFound
