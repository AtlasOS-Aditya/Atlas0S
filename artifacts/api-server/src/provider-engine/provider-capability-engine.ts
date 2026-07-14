// ──────────────────────────────────────────────────────────────────────────────
// Provider Capability Engine
// Evaluates what a provider can do and generates capability reports
// ──────────────────────────────────────────────────────────────────────────────

import type { ProviderMetadata, ProviderCapabilityData, ProjectProfile, ProviderTier } from "./types";

export interface CapabilityReport {
  readonly providerId: string;
  readonly providerName: string;
  readonly capabilities: ProviderCapabilityData[];
  readonly meetsRequirements: boolean;
  readonly gaps: string[];
  readonly highlights: string[];
}

export class ProviderCapabilityEngine {

  /**
   * Derive structured capability records from provider metadata.
   * These can be stored in the DB or used for comparison.
   */
  extractCapabilities(provider: ProviderMetadata): ProviderCapabilityData[] {
    const caps: Omit<ProviderCapabilityData, "id">[] = [];
    const providerId = provider.id;

    const tier = (t: ProviderTier): ProviderTier => t;

    // Compute
    if (provider.memoryMb != null) {
      caps.push({ providerId, name: "Memory", category: "compute", value: String(provider.memoryMb), unit: "MB", tier: tier("free"), notes: "Base memory allocation" });
    }
    if (provider.cpuCores != null) {
      caps.push({ providerId, name: "CPU Cores", category: "compute", value: String(provider.cpuCores), unit: "vCPU", tier: tier("free"), notes: "" });
    }
    if (provider.execTimeoutSec != null) {
      caps.push({ providerId, name: "Execution Timeout", category: "compute", value: String(provider.execTimeoutSec), unit: "sec", tier: tier("free"), notes: "" });
    }

    // Storage
    if (provider.storageGb != null) {
      caps.push({ providerId, name: "Storage", category: "storage", value: String(provider.storageGb), unit: "GB", tier: tier("free"), notes: `Free tier storage` });
    }

    // Network
    if (provider.bandwidthGb != null) {
      caps.push({ providerId, name: "Bandwidth", category: "network", value: String(provider.bandwidthGb), unit: "GB/month", tier: tier("free"), notes: "" });
    }

    // Build
    if (provider.buildMinutes != null) {
      caps.push({ providerId, name: "Build Minutes", category: "build", value: String(provider.buildMinutes), unit: "min/month", tier: tier("free"), notes: "" });
    }

    // Features
    caps.push({
      providerId, name: "Custom Domains", category: "feature",
      value: provider.customDomainsSupport ? "yes" : "no", unit: "", tier: tier("free"), notes: ""
    });
    caps.push({
      providerId, name: "SSL/TLS", category: "feature",
      value: provider.sslSupport ? "yes" : "no", unit: "", tier: tier("free"), notes: ""
    });
    caps.push({
      providerId, name: "Built-in Monitoring", category: "observability",
      value: provider.monitoringBuiltin ? "yes" : "no", unit: "", tier: tier("free"), notes: ""
    });
    caps.push({
      providerId, name: "Free Tier", category: "pricing",
      value: provider.freeTierAvailable ? "yes" : "no", unit: "", tier: tier("free"), notes: ""
    });

    // Scaling
    caps.push({
      providerId, name: "Scaling Model", category: "scaling",
      value: provider.scalingModel, unit: "", tier: tier("free"), notes: ""
    });

    // Frameworks count
    caps.push({
      providerId, name: "Supported Frameworks", category: "compatibility",
      value: String(provider.supportedFrameworks.length),
      unit: "frameworks", tier: tier("free"),
      notes: provider.supportedFrameworks.slice(0, 5).join(", ")
    });

    // Regions count
    caps.push({
      providerId, name: "Regions", category: "geography",
      value: String(provider.regions.length), unit: "regions", tier: tier("free"),
      notes: provider.regions.slice(0, 3).join(", ")
    });

    return caps.map((c, i) => ({ ...c, id: `${providerId}-cap-${i}` }));
  }

  /**
   * Generate a capability report against a project profile.
   */
  reportForProject(provider: ProviderMetadata, profile: ProjectProfile): CapabilityReport {
    const capabilities = this.extractCapabilities(provider);
    const gaps: string[] = [];
    const highlights: string[] = [];

    // Framework coverage
    const matchedFrameworks = profile.frameworks.filter((f) =>
      provider.supportedFrameworks.some((sf) => sf.toLowerCase().includes(f.toLowerCase()))
    );
    if (profile.frameworks.length > 0 && matchedFrameworks.length === 0) {
      gaps.push(`Frameworks not listed: ${profile.frameworks.join(", ")}`);
    } else if (matchedFrameworks.length > 0) {
      highlights.push(`Supports: ${matchedFrameworks.join(", ")}`);
    }

    // Language coverage
    const matchedLangs = profile.languages.filter((l) =>
      provider.supportedLanguages.some((sl) => sl.toLowerCase().includes(l.toLowerCase()))
    );
    if (profile.languages.length > 0 && matchedLangs.length < profile.languages.length) {
      const missing = profile.languages.filter((l) => !matchedLangs.includes(l));
      gaps.push(`Languages not listed: ${missing.join(", ")}`);
    }

    // Budget alignment
    if (profile.budget === "free" && !provider.freeTierAvailable) {
      gaps.push("No free tier — does not match free budget requirement");
    } else if (provider.freeTierAvailable) {
      highlights.push("Free tier available");
    }

    // Advantages are always highlights
    provider.knownAdvantages.slice(0, 3).forEach((a) => highlights.push(a));

    // Known limitations as gaps
    provider.knownLimitations.slice(0, 2).forEach((l) => gaps.push(l));

    const meetsRequirements = gaps.length === 0;

    return {
      providerId:       provider.id,
      providerName:     provider.name,
      capabilities,
      meetsRequirements,
      gaps,
      highlights,
    };
  }
}

export const providerCapabilityEngine = new ProviderCapabilityEngine();
