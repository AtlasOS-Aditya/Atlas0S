import { credentialRepository } from "./credential-repository";
import type {
  Credential,
  CreateCredentialInput,
  UpdateCredentialInput,
  TestResult,
  CredentialProvider,
} from "./types";

/** Base URLs for connection tests */
const TEST_ENDPOINTS: Record<CredentialProvider, { url: string; label: string }> = {
  github: { url: "https://api.github.com/user", label: "GitHub API" },
  vercel: { url: "https://api.vercel.com/v2/user", label: "Vercel API" },
  render: { url: "https://api.render.com/v1/owners?limit=1", label: "Render API" },
  neon: { url: "https://console.neon.tech/api/v2/projects?limit=1", label: "Neon API" },
};

export class CredentialService {
  private static instance: CredentialService;
  static getInstance(): CredentialService {
    if (!CredentialService.instance)
      CredentialService.instance = new CredentialService();
    return CredentialService.instance;
  }

  async list(): Promise<Credential[]> {
    return credentialRepository.list();
  }

  async get(id: string): Promise<Credential | null> {
    return credentialRepository.findById(id);
  }

  async create(input: CreateCredentialInput): Promise<Credential> {
    if (!input.name?.trim()) throw new Error("Credential name is required");
    if (!input.value?.trim()) throw new Error("Credential value is required");
    return credentialRepository.create(
      input.name.trim(),
      input.provider,
      input.value.trim(),
    );
  }

  async update(id: string, input: UpdateCredentialInput): Promise<Credential | null> {
    return credentialRepository.update(id, input.name, input.value?.trim());
  }

  async delete(id: string): Promise<boolean> {
    return credentialRepository.delete(id);
  }

  async testConnection(id: string): Promise<TestResult> {
    const cred = await credentialRepository.findById(id);
    if (!cred) return { success: false, message: "Credential not found" };

    const plainValue = await credentialRepository.getDecryptedValue(id);
    if (!plainValue) return { success: false, message: "Could not read credential value" };

    // Neon organization keys are stored as "<api_key>|org:<org_id>".
    // Strip the suffix for the Authorization header and include org_id in the URL.
    let testToken = plainValue;
    let testUrl: string | undefined;
    if (cred.provider === "neon") {
      const m = plainValue.match(/^(.+?)\|org:([^\s]+)$/);
      if (m) {
        testToken = m[1];
        testUrl = `https://console.neon.tech/api/v2/projects?limit=1&org_id=${m[2]}`;
      }
    }

    const endpoint = TEST_ENDPOINTS[cred.provider];
    // Use testUrl when present (Neon org key) rather than mutating the shared endpoint object.
    const urlToFetch = testUrl ?? endpoint.url;

    try {
      const res = await fetch(urlToFetch, {
        headers: {
          Authorization: `Bearer ${testToken}`,
          "User-Agent": "Atlas-OS/1.0",
          // GitHub requires its own vendor media type; all other providers use JSON.
          Accept:
            cred.provider === "github"
              ? "application/vnd.github+json"
              : "application/json",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        let username: string | undefined;
        try {
          const json = (await res.json()) as Record<string, unknown>;
          username =
            (json.login as string) ??
            (json.name as string) ??
            (json.email as string) ??
            undefined;
        } catch {
          // ignore parse errors
        }
        const msg = `Connected to ${endpoint.label} successfully`;
        await credentialRepository.setTestResult(id, "valid", msg);
        return { success: true, message: msg, username };
      }

      // Capture the response body for actionable error messages
      let body = "";
      try { body = await res.text(); } catch { /* ignore */ }

      // Neon organization API keys return HTTP 400 "org_id is required" when the
      // projects endpoint is called without an org_id. The key itself is valid —
      // the connector handles org_id automatically at deploy time.
      if (cred.provider === "neon" && res.status === 400 && body.includes("org_id is required")) {
        const msg = "Connected to Neon API successfully (organization key — org_id will be resolved automatically)";
        await credentialRepository.setTestResult(id, "valid", msg);
        return { success: true, message: msg };
      }

      // Neon org-key test: the API key was accepted but the org_id suffix is wrong.
      // A 404 (or any non-401 failure) when querying with an explicit org_id means
      // the org does not exist or this key has no access to it.
      if (cred.provider === "neon" && testUrl) {
        const msg =
          res.status === 401
            ? `Authentication failed — check your Neon API key`
            : `Organization ID not found or inaccessible (HTTP ${res.status}) — verify the org_id in Neon Organization Settings`;
        await credentialRepository.setTestResult(id, "invalid", msg);
        return { success: false, message: msg };
      }

      const bodySnippet = body.slice(0, 200);
      const msg =
        res.status === 401
          ? `Authentication failed — check your ${endpoint.label} token`
          : res.status === 403
            ? `Permission denied — token may lack required scopes`
            : `${endpoint.label} returned HTTP ${res.status}${bodySnippet ? `: ${bodySnippet}` : ""}`;
      await credentialRepository.setTestResult(id, "invalid", msg);
      return { success: false, message: msg };
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "TimeoutError"
          ? `Connection timed out — ${endpoint.label} did not respond`
          : `Connection failed — ${err instanceof Error ? err.message : String(err)}`;
      await credentialRepository.setTestResult(id, "invalid", msg);
      return { success: false, message: msg };
    }
  }

  /** Retrieve decrypted value for internal engine use only */
  async getDecryptedValue(id: string): Promise<string | null> {
    return credentialRepository.getDecryptedValue(id);
  }
}

export const credentialService = CredentialService.getInstance();
