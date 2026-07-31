export type CredentialProvider = "github" | "vercel" | "render" | "neon";
export type CredentialStatus = "untested" | "valid" | "invalid";

export interface Credential {
  id: string;
  name: string;
  provider: CredentialProvider;
  hint: string | null;
  status: CredentialStatus;
  lastTestedAt: string | null;
  testMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TestResult {
  success: boolean;
  message: string;
  username?: string;
}

export const PROVIDER_LABELS: Record<CredentialProvider, string> = {
  github: "GitHub",
  vercel: "Vercel",
  render: "Render",
  neon: "Neon",
};

export const PROVIDER_DESCRIPTIONS: Record<CredentialProvider, string> = {
  github: "Personal Access Token (PAT) for repository access",
  vercel: "Vercel API token for frontend deployments",
  render: "Render API key for backend deployments",
  neon: "Neon API key for serverless PostgreSQL provisioning",
};

export const PROVIDER_TOKEN_URLS: Record<CredentialProvider, string> = {
  github: "https://github.com/settings/tokens/new?scopes=repo,read:org&description=Atlas+OS",
  vercel: "https://vercel.com/account/tokens",
  render: "https://dashboard.render.com/u/account/api-keys",
  neon: "https://console.neon.tech/app/settings/api-keys",
};

export const PROVIDER_TOKEN_LABELS: Record<CredentialProvider, string> = {
  github: "Generate token on GitHub →",
  vercel: "Get token from Vercel →",
  render: "Get API key from Render →",
  neon: "Get API key from Neon →",
};

export const PROVIDER_COLORS: Record<CredentialProvider, string> = {
  github: "text-white",
  vercel: "text-white",
  render: "text-emerald-400",
  neon: "text-green-400",
};

export const PROVIDER_BG: Record<CredentialProvider, string> = {
  github: "bg-zinc-800",
  vercel: "bg-zinc-900",
  render: "bg-emerald-950",
  neon: "bg-green-950",
};

export const STATUS_COLORS: Record<CredentialStatus, string> = {
  untested: "text-zinc-400",
  valid: "text-green-400",
  invalid: "text-red-400",
};

export const STATUS_BG: Record<CredentialStatus, string> = {
  untested: "bg-zinc-800 text-zinc-300",
  valid: "bg-green-900/40 text-green-300",
  invalid: "bg-red-900/40 text-red-300",
};
