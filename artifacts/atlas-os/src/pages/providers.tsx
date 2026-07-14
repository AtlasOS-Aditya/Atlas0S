import { ProviderDashboard } from "@/components/provider/ProviderDashboard";

export default function ProvidersPage() {
  return (
    <div className="flex flex-col h-full p-6 gap-1">
      <div className="flex-shrink-0">
        <h1 className="text-2xl font-bold text-white">Providers</h1>
        <p className="text-zinc-400 text-sm mt-1">
          Intelligence engine for hosting, database, storage, auth, and AI providers.
        </p>
      </div>
      <div className="flex-1 min-h-0 mt-4">
        <ProviderDashboard />
      </div>
    </div>
  );
}
