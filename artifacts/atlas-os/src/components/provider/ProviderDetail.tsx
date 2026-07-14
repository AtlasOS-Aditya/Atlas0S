import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Provider } from "@/types/provider";
import {
  PROVIDER_TYPE_ICONS, STATUS_COLORS, SCALING_LABELS,
} from "@/types/provider";
import { CheckCircle2, XCircle, ExternalLink, Globe, Cpu, HardDrive, Zap, Shield } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProviderDetailProps {
  provider: Provider;
  onClose?: () => void;
}

function LimitRow({ label, value, unit }: { label: string; value?: number | string; unit?: string }) {
  if (value == null) return null;
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/60">
      <span className="text-zinc-400 text-xs">{label}</span>
      <span className="text-white text-xs font-mono">{value}{unit ? ` ${unit}` : ""}</span>
    </div>
  );
}

function BoolRow({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-zinc-800/60">
      <span className="text-zinc-400 text-xs">{label}</span>
      {value
        ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
        : <XCircle className="w-3.5 h-3.5 text-zinc-600" />}
    </div>
  );
}

export function ProviderDetail({ provider, onClose }: ProviderDetailProps) {
  const icon = PROVIDER_TYPE_ICONS[provider.type];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-5 border-b border-zinc-800 flex items-start gap-3">
        <span className="text-3xl">{icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-white">{provider.name}</h2>
            <span className={cn("text-[10px] font-medium uppercase", STATUS_COLORS[provider.status])}>
              {provider.status}
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-0.5">{provider.description}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-zinc-500">
            <span className="capitalize">{SCALING_LABELS[provider.scalingModel]}</span>
            <span>·</span>
            <span>{provider.type}</span>
            {provider.website && (
              <>
                <span>·</span>
                <a
                  href={provider.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#E8700A] flex items-center gap-1 hover:underline"
                >
                  Website <ExternalLink className="w-3 h-3" />
                </a>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex-1 overflow-auto">
        <Tabs defaultValue="overview" className="h-full">
          <TabsList className="w-full rounded-none border-b border-zinc-800 bg-transparent h-9 px-4 justify-start gap-0">
            {["overview", "pricing", "limits", "integration"].map((tab) => (
              <TabsTrigger
                key={tab}
                value={tab}
                className="text-xs px-3 h-full rounded-none border-b-2 border-transparent data-[state=active]:border-[#E8700A] data-[state=active]:text-white text-zinc-500 capitalize"
              >
                {tab}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Overview */}
          <TabsContent value="overview" className="p-4 space-y-5 mt-0">
            {/* Feature flags */}
            <section>
              <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Features</h3>
              <div className="grid grid-cols-2 gap-x-4">
                <BoolRow label="Free Tier"        value={provider.freeTierAvailable} />
                <BoolRow label="Custom Domains"   value={provider.customDomainsSupport} />
                <BoolRow label="SSL / TLS"        value={provider.sslSupport} />
                <BoolRow label="Built-in Monitor" value={provider.monitoringBuiltin} />
              </div>
            </section>

            {/* Advantages */}
            {provider.knownAdvantages.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Advantages</h3>
                <ul className="space-y-1">
                  {provider.knownAdvantages.map((a, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-zinc-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                      {a}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Limitations */}
            {provider.knownLimitations.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Limitations</h3>
                <ul className="space-y-1">
                  {provider.knownLimitations.map((l, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-zinc-400">
                      <XCircle className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" />
                      {l}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Regions */}
            <section>
              <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Regions
              </h3>
              <div className="flex flex-wrap gap-1">
                {provider.regions.map((r) => (
                  <span key={r} className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700 font-mono">
                    {r}
                  </span>
                ))}
              </div>
            </section>

            {/* Tags */}
            {provider.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {provider.tags.map((t) => (
                  <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500 border border-zinc-700">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Pricing */}
          <TabsContent value="pricing" className="p-4 space-y-4 mt-0">
            <div className="flex items-center gap-3 text-xs text-zinc-500 pb-2 border-b border-zinc-800">
              <span>Currency: {provider.pricing.currency}</span>
              {provider.pricing.usageBased && <span className="text-[#E8700A]">Usage-based</span>}
              {provider.pricing.freeTier && <span className="text-emerald-400">Free tier</span>}
            </div>
            <div className="space-y-3">
              {provider.pricing.tiers.map((tier, i) => (
                <div key={i} className="rounded-lg border border-zinc-800 bg-zinc-800/40 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-white capitalize">{tier.tier}</span>
                    <span className="text-sm font-bold text-[#E8700A]">
                      {tier.monthlyCost === 0 ? "Free" : typeof tier.monthlyCost === "number" ? `$${tier.monthlyCost}/mo` : tier.monthlyCost}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {tier.features.map((f, j) => (
                      <li key={j} className="text-xs text-zinc-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 flex-shrink-0" /> {f}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {provider.pricing.notes && (
              <p className="text-zinc-500 text-xs italic">{provider.pricing.notes}</p>
            )}
          </TabsContent>

          {/* Limits */}
          <TabsContent value="limits" className="p-4 space-y-4 mt-0">
            <div className="space-y-0">
              <LimitRow label="Memory"            value={provider.memoryMb}          unit="MB" />
              <LimitRow label="CPU Cores"          value={provider.cpuCores}          unit="vCPU" />
              <LimitRow label="Storage"            value={provider.storageGb}         unit="GB" />
              <LimitRow label="Bandwidth"          value={provider.bandwidthGb}       unit="GB/month" />
              <LimitRow label="Build Minutes"      value={provider.buildMinutes}      unit="min/month" />
              <LimitRow label="Exec Timeout"       value={provider.execTimeoutSec}    unit="sec" />
              <LimitRow label="Request Timeout"    value={provider.requestTimeoutSec} unit="sec" />
            </div>
            {!provider.memoryMb && !provider.storageGb && !provider.bandwidthGb && (
              <p className="text-zinc-600 text-xs">No specific compute limits documented — typically unlimited or plan-dependent.</p>
            )}
          </TabsContent>

          {/* Integration */}
          <TabsContent value="integration" className="p-4 space-y-5 mt-0">
            {/* Frameworks */}
            <section>
              <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Frameworks</h3>
              <div className="flex flex-wrap gap-1">
                {provider.supportedFrameworks.map((f) => (
                  <span key={f} className="text-[11px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                    {f}
                  </span>
                ))}
              </div>
            </section>

            {/* Languages */}
            <section>
              <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Languages</h3>
              <div className="flex flex-wrap gap-1">
                {provider.supportedLanguages.map((l) => (
                  <span key={l} className="text-[11px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20">
                    {l}
                  </span>
                ))}
              </div>
            </section>

            {/* Env Vars */}
            {provider.envVarPatterns.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">
                  <Shield className="w-3.5 h-3.5 inline mr-1" />Environment Variables
                </h3>
                <div className="rounded-lg bg-zinc-950 border border-zinc-800 p-3 font-mono text-[11px] text-emerald-400 space-y-1">
                  {provider.envVarPatterns.map((p) => (
                    <div key={p}>{p}</div>
                  ))}
                </div>
                {provider.secretsSupport && (
                  <p className="text-zinc-500 text-xs mt-2">{provider.secretsSupport}</p>
                )}
              </section>
            )}

            {/* Databases */}
            {provider.supportedDatabases.length > 0 && (
              <section>
                <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wide mb-2">Databases</h3>
                <div className="flex flex-wrap gap-1">
                  {provider.supportedDatabases.map((d) => (
                    <span key={d} className="text-[11px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {d}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
