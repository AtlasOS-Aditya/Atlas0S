import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { Provider, ProviderType } from "@/types/provider";
import { PROVIDER_TYPE_ICONS, STATUS_COLORS, SCALING_LABELS } from "@/types/provider";
import { Globe, CheckCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProviderCardProps {
  provider:   Provider;
  selected?:  boolean;
  onClick?:   () => void;
  className?: string;
}

const TYPE_BG: Record<ProviderType, string> = {
  hosting:    "bg-blue-500/10 text-blue-400 border-blue-500/20",
  database:   "bg-purple-500/10 text-purple-400 border-purple-500/20",
  storage:    "bg-amber-500/10 text-amber-400 border-amber-500/20",
  auth:       "bg-rose-500/10 text-rose-400 border-rose-500/20",
  ai:         "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  git:        "bg-slate-500/10 text-slate-400 border-slate-500/20",
  container:  "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
  cdn:        "bg-orange-500/10 text-orange-400 border-orange-500/20",
  monitoring: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  email:      "bg-teal-500/10 text-teal-400 border-teal-500/20",
  queue:      "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  cache:      "bg-pink-500/10 text-pink-400 border-pink-500/20",
};

export function ProviderCard({ provider, selected, onClick, className }: ProviderCardProps) {
  const icon    = PROVIDER_TYPE_ICONS[provider.type];
  const typeBg  = TYPE_BG[provider.type] ?? "bg-zinc-500/10 text-zinc-400 border-zinc-500/20";
  const firstTier = provider.pricing.tiers[0];
  const costLabel = firstTier?.monthlyCost === 0
    ? "Free"
    : typeof firstTier?.monthlyCost === "number"
    ? `From $${firstTier.monthlyCost}/mo`
    : firstTier?.monthlyCost ?? "Usage-based";

  return (
    <Card
      onClick={onClick}
      className={cn(
        "bg-zinc-900 border-zinc-800 transition-all cursor-pointer",
        "hover:border-[#E8700A]/40 hover:bg-zinc-800/60",
        selected && "border-[#E8700A] ring-1 ring-[#E8700A]/30",
        className
      )}
    >
      <CardHeader className="pb-2 pt-4 px-4">
        <div className="flex items-start justify-between gap-2">
          {/* Icon + name */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xl flex-shrink-0">{icon}</span>
            <div className="min-w-0">
              <p className="font-semibold text-white text-sm truncate">{provider.name}</p>
              <p className={cn("text-[10px] font-medium", STATUS_COLORS[provider.status])}>
                {provider.status.toUpperCase()}
              </p>
            </div>
          </div>

          {/* Type badge */}
          <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-medium flex-shrink-0 mt-0.5", typeBg)}>
            {provider.type}
          </span>
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4 space-y-3">
        {/* Description */}
        <p className="text-zinc-400 text-xs line-clamp-2 leading-relaxed">
          {provider.description}
        </p>

        {/* Scaling + cost */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-zinc-500 text-[11px]">{SCALING_LABELS[provider.scalingModel]}</span>
          <span className="text-[#E8700A] text-[11px] font-medium">{costLabel}</span>
        </div>

        {/* Feature pills */}
        <div className="flex flex-wrap gap-1">
          {provider.freeTierAvailable && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Free tier
            </span>
          )}
          {provider.customDomainsSupport && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-700/50 text-zinc-400 border border-zinc-700">
              Custom domains
            </span>
          )}
          {provider.monitoringBuiltin && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-700/50 text-zinc-400 border border-zinc-700">
              Monitoring
            </span>
          )}
        </div>

        {/* Regions */}
        <p className="text-zinc-600 text-[10px] flex items-center gap-1">
          <Globe className="w-3 h-3" />
          {provider.regions.length === 1 && provider.regions[0].startsWith("global")
            ? "Global edge"
            : provider.regions[0] === "self-hosted"
            ? "Self-hosted"
            : `${provider.regions.length} region${provider.regions.length !== 1 ? "s" : ""}`}
        </p>
      </CardContent>
    </Card>
  );
}
