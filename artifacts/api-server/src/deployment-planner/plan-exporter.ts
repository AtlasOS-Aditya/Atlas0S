import { DeploymentPlan } from "./types";

// ─── Plan Exporter ────────────────────────────────────────────────────────────

export class PlanExporter {
  // ─── JSON Export ─────────────────────────────────────────────────────────────

  toJSON(plan: DeploymentPlan): string {
    return JSON.stringify(plan, null, 2);
  }

  // ─── Markdown Export ──────────────────────────────────────────────────────────

  toMarkdown(plan: DeploymentPlan): string {
    const lines: string[] = [];
    const ts = new Date(plan.generatedAt).toLocaleString();

    lines.push(`# Deployment Plan — ${plan.projectSummary.name}`);
    lines.push(`> Generated: ${ts} | Confidence: ${plan.overallConfidence}% | Readiness: ${plan.readinessScore}%`);
    lines.push("");

    // ── Project Summary ────────────────────────────────────────────────────────
    lines.push("## Project Summary");
    lines.push("");
    lines.push(`| Field | Value |`);
    lines.push(`|-------|-------|`);
    lines.push(`| Frontend | ${plan.projectSummary.frontend ?? "Not detected"} |`);
    lines.push(`| Backend | ${plan.projectSummary.backend ?? "Not detected"} |`);
    lines.push(`| Database | ${plan.projectSummary.database ?? "None"} |`);
    lines.push(`| ORM | ${plan.projectSummary.orm ?? "None"} |`);
    lines.push(`| Package Manager | ${plan.projectSummary.packageManager} |`);
    lines.push(`| Readiness Score | ${plan.readinessScore}% |`);
    lines.push(`| Deployment Confidence | ${plan.overallConfidence}% |`);
    lines.push("");

    if (plan.projectSummary.detectedFrameworks.length > 0) {
      lines.push(`**Detected Frameworks:** ${plan.projectSummary.detectedFrameworks.join(", ")}`);
      lines.push("");
    }

    if (plan.projectSummary.missingSecrets.length > 0) {
      lines.push(`**⚠️ Missing Secrets:** ${plan.projectSummary.missingSecrets.join(", ")}`);
      lines.push("");
    }

    // ── Provider Recommendations ───────────────────────────────────────────────
    lines.push("## Provider Recommendations");
    lines.push("");

    for (const rec of plan.recommendations) {
      lines.push(`### ${this.roleLabel(rec.role)}: ${rec.providerName}`);
      lines.push("");
      lines.push(`> ${rec.reason}`);
      lines.push("");
      lines.push(`| Metric | Value |`);
      lines.push(`|--------|-------|`);
      lines.push(`| Compatibility Score | ${rec.compatibilityScore}% |`);
      lines.push(`| Confidence Score | ${rec.confidenceScore}% |`);
      lines.push(`| Estimated Monthly Cost | ${rec.estimatedMonthlyCost} |`);
      lines.push(`| Estimated Build Time | ${rec.estimatedBuildTime} |`);
      lines.push(`| Estimated Deployment Time | ${rec.estimatedDeploymentTime} |`);
      lines.push("");

      if (rec.pros.length > 0) {
        lines.push("**Pros:**");
        rec.pros.forEach((p) => lines.push(`- ✅ ${p}`));
        lines.push("");
      }
      if (rec.cons.length > 0) {
        lines.push("**Cons:**");
        rec.cons.forEach((c) => lines.push(`- ⚠️ ${c}`));
        lines.push("");
      }
      if (rec.tradeOffs.length > 0) {
        lines.push("**Trade-offs:**");
        rec.tradeOffs.forEach((t) => lines.push(`- ⚖️ ${t}`));
        lines.push("");
      }
      if (rec.alternatives.length > 0) {
        lines.push("**Alternatives:**");
        rec.alternatives.forEach((a) =>
          lines.push(`- **${a.name}** (${a.estimatedMonthlyCost}): ${a.reason}`)
        );
        lines.push("");
      }
    }

    // ── Deployment Checklist ──────────────────────────────────────────────────
    lines.push("## Deployment Checklist");
    lines.push("");

    for (const step of plan.steps) {
      const req = step.required ? "" : " *(optional)*";
      lines.push(`### Step ${step.order}: ${step.title}${req}`);
      lines.push(`*Estimated time: ${step.estimatedTime}*`);
      lines.push("");
      lines.push(step.description);
      lines.push("");
    }

    // ── Environment Variables ─────────────────────────────────────────────────
    lines.push("## Environment Variables");
    lines.push("");

    const required = plan.envVars.filter((v) => v.category === "required");
    const optional = plan.envVars.filter((v) => v.category === "optional");

    if (required.length > 0) {
      lines.push("### Required Variables");
      lines.push("");
      lines.push("| Variable | Description | Provider | Status |");
      lines.push("|----------|-------------|----------|--------|");
      for (const v of required) {
        const status = v.missing ? "⚠️ Missing" : v.detected ? "✅ Detected" : "➕ Add";
        const provider = v.provider ?? "Project";
        lines.push(`| \`${v.name}\` | ${v.description} | ${provider} | ${status} |`);
      }
      lines.push("");
    }

    if (optional.length > 0) {
      lines.push("### Optional Variables");
      lines.push("");
      lines.push("| Variable | Description |");
      lines.push("|----------|-------------|");
      for (const v of optional) {
        lines.push(`| \`${v.name}\` | ${v.description} |`);
      }
      lines.push("");
    }

    // ── Cost Estimate ────────────────────────────────────────────────────────
    lines.push("## Cost Estimate");
    lines.push("");
    lines.push(
      `**Estimated Monthly Cost:** ${plan.costEstimate.totalMonthlyMin} – ${plan.costEstimate.totalMonthlyMax}`
    );
    lines.push("");
    if (plan.costEstimate.freeTierEligible) {
      lines.push(`> 💚 ${plan.costEstimate.freeTierDescription}`);
      lines.push("");
    }

    lines.push("| Service | Provider | Monthly Cost | Free Tier |");
    lines.push("|---------|----------|--------------|-----------|");
    for (const item of plan.costEstimate.breakdown) {
      const ft = item.freeTier ? `✅ ${item.freeTierLimit ?? "Yes"}` : "❌ No";
      lines.push(`| ${item.service} | ${item.provider} | ${item.monthlyMin}–${item.monthlyMax} | ${ft} |`);
    }
    lines.push("");

    if (plan.costEstimate.scalingLimits.length > 0) {
      lines.push("**Scaling Limits & Notes:**");
      plan.costEstimate.scalingLimits.forEach((l) => lines.push(`- ${l}`));
      lines.push("");
    }

    // ── Risk Analysis ────────────────────────────────────────────────────────
    lines.push("## Risk Analysis");
    lines.push("");

    const bySeverity = {
      critical: plan.risks.filter((r) => r.severity === "critical"),
      high: plan.risks.filter((r) => r.severity === "high"),
      medium: plan.risks.filter((r) => r.severity === "medium"),
      low: plan.risks.filter((r) => r.severity === "low"),
    };

    for (const [severity, risks] of Object.entries(bySeverity)) {
      if (risks.length === 0) continue;
      const emoji = { critical: "🔴", high: "🟠", medium: "🟡", low: "🟢" }[severity] ?? "⚪";
      lines.push(`### ${emoji} ${this.capitalize(severity)} Risks`);
      lines.push("");
      for (const risk of risks) {
        lines.push(`#### ${risk.title}`);
        lines.push(`**Category:** ${risk.category}`);
        lines.push("");
        lines.push(risk.description);
        lines.push("");
        lines.push(`**Mitigation:** ${risk.mitigation}`);
        lines.push("");
      }
    }

    lines.push("---");
    lines.push(`*Generated by Atlas OS Deployment Planner — ${ts}*`);

    return lines.join("\n");
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  private roleLabel(role: string): string {
    const labels: Record<string, string> = {
      frontend: "Frontend",
      backend: "Backend",
      database: "Database",
      storage: "Storage",
      authentication: "Authentication",
      ai_provider: "AI Provider",
    };
    return labels[role] ?? role;
  }

  private capitalize(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}

export const planExporter = new PlanExporter();
