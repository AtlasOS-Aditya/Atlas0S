import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ProviderCard } from "./ProviderCard";
import { ProviderDetail } from "./ProviderDetail";
import { ProviderComparison } from "./ProviderComparison";
import {
  useProviders,
  useProviderStats,
  useCompareProviders,
  useCompatibilityScore,
} from "@/hooks/use-providers";
import type { Provider, ProviderType, ComparisonResult } from "@/types/provider";
import { PROVIDER_TYPE_ICONS, PROVIDER_TYPE_LABELS } from "@/types/provider";
import { Search, RefreshCw, GitCompare, Loader2, Zap, Database, Shield, Globe, Bot } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_FILTERS: Array<{ type?: ProviderType; label: string; icon: string }> = [
  { label: "All",       icon: "🌐" },
  { type: "hosting",  label: "Hosting",  icon: PROVIDER_TYPE_ICONS.hosting },
  { type: "database", label: "Database", icon: PROVIDER_TYPE_ICONS.database },
  { type: "storage",  label: "Storage",  icon: PROVIDER_TYPE_ICONS.storage },
  { type: "auth",     label: "Auth",     icon: PROVIDER_TYPE_ICONS.auth },
  { type: "ai",       label: "AI",       icon: PROVIDER_TYPE_ICONS.ai },
];

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, icon: Icon, color }: {
  label: string; value: number | string; sub?: string;
  icon: React.ElementType; color: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 flex items-start gap-3">
      <div className={cn("p-2 rounded-lg", color)}>
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <p className="text-2xl font-bold text-white">{value}</p>
        <p className="text-xs text-zinc-400">{label}</p>
        {sub && <p className="text-[11px] text-zinc-600 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

export function ProviderDashboard() {
  const [search,      setSearch]      = useState("");
  const [typeFilter,  setTypeFilter]  = useState<ProviderType | undefined>(undefined);
  const [freeTier,    setFreeTier]    = useState(false);
  const [selected,    setSelected]    = useState<Provider | null>(null);
  const [compareList, setCompareList] = useState<string[]>([]);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const [tab,         setTab]         = useState("providers");

  const { data: providersResp, isLoading, refetch } = useProviders({
    type: typeFilter, freeTier: freeTier || undefined, search: search || undefined,
  });
  const { data: stats } = useProviderStats();
  const compareMutation   = useCompareProviders();
  const compatMutation    = useCompatibilityScore();

  const providers = providersResp?.data ?? [];

  // Handle card click: select or toggle compare list
  function handleCardClick(provider: Provider) {
    if (compareList.length > 0) {
      toggleCompare(provider.id);
    } else {
      setSelected((prev) => prev?.id === provider.id ? null : provider);
    }
  }

  function toggleCompare(id: string) {
    setCompareList((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  }

  async function runComparison() {
    if (compareList.length < 2) return;
    const result = await compareMutation.mutateAsync(compareList);
    setComparisonResult(result);
    setCompareList([]);
    setTab("comparison");
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Providers"  value={stats?.total ?? providers.length}          icon={Globe}    color="bg-blue-500/10 text-blue-400" />
        <StatCard label="With Free Tier"   value={stats?.withFreeTier ?? "—"}                icon={Zap}      color="bg-emerald-500/10 text-emerald-400" />
        <StatCard label="Provider Types"   value={stats?.types?.length ?? 0}                 icon={Database} color="bg-purple-500/10 text-purple-400" />
        <StatCard label="Active Plugins"   value={stats?.plugins ?? 0}                       icon={Bot}      color="bg-[#E8700A]/10 text-[#E8700A]" />
      </div>

      {/* Main panel */}
      <div className="flex-1 flex gap-4 min-h-0">
        {/* Left pane */}
        <div className="flex-1 flex flex-col min-w-0">
          <Tabs value={tab} onValueChange={setTab} className="flex flex-col h-full">
            <div className="flex items-center gap-3 mb-3">
              <TabsList className="bg-zinc-900 border border-zinc-800 h-8">
                <TabsTrigger value="providers"   className="text-xs data-[state=active]:text-white data-[state=active]:bg-zinc-700">Providers</TabsTrigger>
                <TabsTrigger value="comparison"  className="text-xs data-[state=active]:text-white data-[state=active]:bg-zinc-700">Comparison</TabsTrigger>
              </TabsList>
              <div className="flex-1" />
              <Button variant="outline" size="sm" onClick={() => refetch()} className="h-8 text-xs border-zinc-700 text-zinc-400">
                <RefreshCw className="w-3 h-3 mr-1.5" /> Refresh
              </Button>
            </div>

            {/* Providers tab */}
            <TabsContent value="providers" className="flex-1 flex flex-col min-h-0 mt-0">
              {/* Search + filters */}
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <div className="relative flex-1 min-w-40">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
                  <Input
                    placeholder="Search providers…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-8 text-xs pl-8 bg-zinc-900 border-zinc-700 text-white"
                  />
                </div>
                {TYPE_FILTERS.map((f) => (
                  <button
                    key={f.label}
                    onClick={() => setTypeFilter(f.type)}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-md border transition-colors",
                      typeFilter === f.type
                        ? "border-[#E8700A] text-[#E8700A] bg-[#E8700A]/10"
                        : "border-zinc-700 text-zinc-400 hover:border-zinc-500"
                    )}
                  >
                    {f.icon} {f.label}
                  </button>
                ))}
                <button
                  onClick={() => setFreeTier((v) => !v)}
                  className={cn(
                    "text-xs px-2.5 py-1 rounded-md border transition-colors",
                    freeTier ? "border-emerald-500 text-emerald-400 bg-emerald-500/10" : "border-zinc-700 text-zinc-400 hover:border-zinc-500"
                  )}
                >
                  Free tier
                </button>
              </div>

              {/* Compare toolbar */}
              {compareList.length > 0 && (
                <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-[#E8700A]/10 border border-[#E8700A]/30">
                  <GitCompare className="w-3.5 h-3.5 text-[#E8700A]" />
                  <span className="text-xs text-[#E8700A]">
                    {compareList.length} selected for comparison
                  </span>
                  <Button
                    size="sm"
                    className="h-6 text-xs ml-auto bg-[#E8700A] hover:bg-[#E8700A]/90 text-white"
                    onClick={runComparison}
                    disabled={compareList.length < 2 || compareMutation.isPending}
                  >
                    {compareMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Compare"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs text-zinc-400"
                    onClick={() => setCompareList([])}
                  >
                    Cancel
                  </Button>
                </div>
              )}

              {compareList.length === 0 && (
                <p className="text-zinc-600 text-xs mb-2">
                  Click providers to view details. Use the{" "}
                  <button
                    className="text-[#E8700A] hover:underline"
                    onClick={() => {
                      if (providers[0]) toggleCompare(providers[0].id);
                    }}
                  >
                    Compare
                  </button>{" "}
                  flow to select 2–4 providers.
                </p>
              )}

              {/* Grid */}
              {isLoading ? (
                <div className="flex items-center justify-center h-40">
                  <Loader2 className="w-5 h-5 animate-spin text-zinc-500" />
                </div>
              ) : (
                <div className="flex-1 overflow-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pb-2">
                    {providers.map((p) => (
                      <ProviderCard
                        key={p.id}
                        provider={p}
                        selected={selected?.id === p.id || compareList.includes(p.id)}
                        onClick={() => handleCardClick(p)}
                      />
                    ))}
                  </div>
                  {providers.length === 0 && (
                    <div className="text-center py-16 text-zinc-500 text-sm">
                      No providers found. Try adjusting your filters.
                    </div>
                  )}
                </div>
              )}
            </TabsContent>

            {/* Comparison tab */}
            <TabsContent value="comparison" className="flex-1 overflow-auto mt-0">
              {comparisonResult ? (
                <ProviderComparison result={comparisonResult} />
              ) : (
                <div className="flex flex-col items-center justify-center h-full gap-4 text-zinc-500">
                  <GitCompare className="w-8 h-8" />
                  <p className="text-sm">Select 2–4 providers and click Compare to see a side-by-side analysis.</p>
                  <Button
                    variant="outline"
                    className="text-xs border-zinc-700 text-zinc-400"
                    onClick={() => setTab("providers")}
                  >
                    Go to Providers
                  </Button>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* Right panel — provider detail */}
        {selected && (
          <div className="w-96 flex-shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-800">
              <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wide">Details</span>
              <div className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 text-xs text-zinc-500 hover:text-zinc-300"
                  onClick={() => {
                    toggleCompare(selected.id);
                    setSelected(null);
                  }}
                >
                  <GitCompare className="w-3 h-3 mr-1" /> Add to compare
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0 text-zinc-500"
                  onClick={() => setSelected(null)}
                >
                  ×
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-auto">
              <ProviderDetail provider={selected} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
