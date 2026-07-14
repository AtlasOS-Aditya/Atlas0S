import { AIContext } from "../ai-engine/types";
import { DeploymentStep, ProviderRecommendation, AnswerMap } from "./types";

// ─── Step Builder ─────────────────────────────────────────────────────────────

export class StepBuilder {
  build(
    ctx: AIContext,
    recommendations: ProviderRecommendation[],
    answers: AnswerMap
  ): DeploymentStep[] {
    const steps: DeploymentStep[] = [];
    let order = 1;

    const dbRec = recommendations.find((r) => r.role === "database");
    const frontendRec = recommendations.find((r) => r.role === "frontend");
    const backendRec = recommendations.find((r) => r.role === "backend");
    const authRec = recommendations.find((r) => r.role === "authentication");
    const storageRec = recommendations.find((r) => r.role === "storage");
    const aiRec = recommendations.find((r) => r.role === "ai_provider");

    const hasDatabase = !!dbRec;
    const hasRepo = !!answers["repository"];
    const hasDomain = !!answers["domain"];

    // Step 1: Repository
    steps.push({
      order: order++,
      title: "Connect GitHub Repository",
      description:
        "Link your source code repository to the deployment platform. All providers support Git-based deployments with automatic builds on push.",
      category: "repository",
      estimatedTime: "5 minutes",
      required: true,
      dependsOn: [],
    });

    // Step 2: Database (if applicable)
    if (hasDatabase && dbRec) {
      steps.push({
        order: order++,
        title: `Create ${dbRec.providerName} Database`,
        description: `Provision a new database instance on ${dbRec.providerName}. Copy the connection string — you will need it in the next step.`,
        category: "database",
        estimatedTime: "5–10 minutes",
        required: true,
        dependsOn: [],
      });
    }

    // Step 3: Environment Variables
    const envRequired = ctx.environment?.required ?? [];
    const envVarList = envRequired.slice(0, 5).join(", ");
    steps.push({
      order: order++,
      title: "Configure Environment Variables",
      description: `Set all required environment variables on your deployment platform${envVarList ? `: ${envVarList}` : ""}. Never commit secrets to your repository.`,
      category: "environment",
      estimatedTime: "10–15 minutes",
      required: true,
      dependsOn: hasDatabase ? [2] : [1],
    });

    // Step 4: Authentication setup (if applicable)
    if (authRec) {
      steps.push({
        order: order++,
        title: `Configure ${authRec.providerName} Authentication`,
        description: `Create an application on ${authRec.providerName}, configure allowed callback URLs, and add the API keys to your environment variables.`,
        category: "authentication",
        estimatedTime: "15–20 minutes",
        required: true,
        dependsOn: [order - 2],
      });
    }

    // Step 5: Storage setup (if applicable and different from hosting)
    if (storageRec && storageRec.providerName !== frontendRec?.providerName) {
      steps.push({
        order: order++,
        title: `Configure ${storageRec.providerName} Storage`,
        description: `Create a storage bucket on ${storageRec.providerName} and configure CORS, public access policies, and access keys.`,
        category: "configuration",
        estimatedTime: "10 minutes",
        required: false,
        dependsOn: [order - 2],
      });
    }

    // Step 6: AI Provider setup (if applicable)
    if (aiRec) {
      steps.push({
        order: order++,
        title: `Configure ${aiRec.providerName} API Access`,
        description: `Generate an API key on ${aiRec.providerName} and add it to your environment variables. Set usage limits to prevent cost overruns.`,
        category: "configuration",
        estimatedTime: "5 minutes",
        required: true,
        dependsOn: [order - 2],
      });
    }

    // Step 7: Deploy Backend
    const backendName = backendRec?.providerName ?? "your hosting provider";
    const buildCmd = ctx.build?.buildCommand ?? "npm run build";
    steps.push({
      order: order++,
      title: `Deploy Backend to ${backendName}`,
      description: `Import your repository, set the build command (\`${buildCmd}\`), and trigger your first deployment. Monitor the build logs for errors.`,
      category: "backend",
      estimatedTime: backendRec?.estimatedDeploymentTime ?? "5–10 minutes",
      required: true,
      dependsOn: [order - 2],
    });

    // Step 8: Deploy Frontend (if separate from backend)
    const frontendName = frontendRec?.providerName ?? "your hosting provider";
    const isSameProvider = frontendRec?.providerName === backendRec?.providerName;

    if (!isSameProvider) {
      steps.push({
        order: order++,
        title: `Deploy Frontend to ${frontendName}`,
        description: `Import your repository on ${frontendName}, configure the build output directory, and set the API base URL environment variable pointing to your deployed backend.`,
        category: "frontend",
        estimatedTime: frontendRec?.estimatedDeploymentTime ?? "2–5 minutes",
        required: true,
        dependsOn: [order - 2],
      });
    }

    // Step 9: Custom Domain (if applicable)
    if (hasDomain) {
      steps.push({
        order: order++,
        title: "Configure Custom Domain",
        description: `Add your custom domain (${answers["domain"] ?? "your domain"}) to the hosting provider, update DNS records, and wait for SSL certificate provisioning.`,
        category: "domain",
        estimatedTime: "15–30 minutes (DNS propagation)",
        required: false,
        dependsOn: [order - 2],
      });
    }

    // Step 10: Verify Health
    steps.push({
      order: order++,
      title: "Verify Deployment Health",
      description:
        "Test all critical paths: API health endpoint, database connectivity, authentication flow, file uploads (if applicable), and any AI features. Check error monitoring for any issues.",
      category: "verification",
      estimatedTime: "15–30 minutes",
      required: true,
      dependsOn: [order - 2],
    });

    return steps;
  }
}

export const stepBuilder = new StepBuilder();
