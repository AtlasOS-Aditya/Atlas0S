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

export interface CreateCredentialInput {
  name: string;
  provider: CredentialProvider;
  value: string; // plaintext — encrypted before storing
}

export interface UpdateCredentialInput {
  name?: string;
  value?: string; // if provided, re-encrypt
}

export interface TestResult {
  success: boolean;
  message: string;
  username?: string; // e.g. GitHub username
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
