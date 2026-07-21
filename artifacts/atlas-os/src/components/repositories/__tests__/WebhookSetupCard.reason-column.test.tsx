/**
 * Tests for the Reason column in WebhookSetupCard's delivery log.
 *
 * Covers:
 * - The reason cell always carries the full string in its `title` attribute
 *   so the tooltip is accurate even when the text is truncated by max-w-[220px]
 * - The cell has the correct responsive visibility classes (`hidden sm:table-cell`)
 * - All three delivery statuses (accepted, rejected, ignored) render a reason cell
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import * as repositoriesHooks from "@/hooks/use-repositories";
import type { WebhookDelivery } from "@/hooks/use-repositories";
import { WebhookSetupCard } from "../WebhookSetupCard";
import type { Repository } from "@/types/repository";

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock("@/hooks/use-repositories", () => ({
  useGenerateWebhookSecret: vi.fn(),
  useWebhookDeliveries: vi.fn(),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

const GITHUB_REPO: Repository = {
  id: "repo-1",
  source: "github",
  repoName: "my-app",
  repoOwner: "acme",
  repoUrl: "https://github.com/acme/my-app",
  branch: "main",
  defaultBranch: "main",
  description: null,
  isPrivate: false,
  status: "connected",
  lastKnownSha: null,
  lastSyncedAt: null,
  hasWebhookSecret: true,
  connectedAt: "2024-01-01T00:00:00Z",
  updatedAt: "2024-01-01T00:00:00Z",
  projectId: "proj-1",
};

function makeDelivery(overrides: Partial<WebhookDelivery> = {}): WebhookDelivery {
  return {
    id: "del-1",
    repoFullName: "acme/my-app",
    ref: "refs/heads/main",
    status: "accepted",
    reason: "push event accepted",
    githubDeliveryId: "abc123",
    receivedAt: new Date().toISOString(),
    ...overrides,
  };
}

function stubHooks(deliveries: WebhookDelivery[]) {
  vi.mocked(repositoriesHooks.useGenerateWebhookSecret).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as unknown as ReturnType<typeof repositoriesHooks.useGenerateWebhookSecret>);

  vi.mocked(repositoriesHooks.useWebhookDeliveries).mockReturnValue({
    data: deliveries,
    isLoading: false,
    isError: false,
    isFetching: false,
  } as unknown as ReturnType<typeof repositoriesHooks.useWebhookDeliveries>);
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("WebhookSetupCard – Reason column", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom doesn't implement clipboard; provide a no-op stub
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it("renders the full reason string in the title attribute for a rejected delivery", () => {
    const longReason =
      "HMAC-SHA256 signature mismatch — secret may be out of sync with GitHub";

    stubHooks([makeDelivery({ status: "rejected", reason: longReason })]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonCell = screen.getByTitle(longReason);
    expect(reasonCell).toBeDefined();
    expect(reasonCell.getAttribute("title")).toBe(longReason);
  });

  it("renders the full reason string in the title attribute for an accepted delivery", () => {
    const reason = "push event accepted for refs/heads/main";
    stubHooks([makeDelivery({ status: "accepted", reason })]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonCell = screen.getByTitle(reason);
    expect(reasonCell.getAttribute("title")).toBe(reason);
  });

  it("renders the full reason string in the title attribute for an ignored delivery", () => {
    const reason = "branch does not match tracked branch";
    stubHooks([makeDelivery({ status: "ignored", reason })]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonCell = screen.getByTitle(reason);
    expect(reasonCell.getAttribute("title")).toBe(reason);
  });

  it("applies hidden sm:table-cell visibility classes to the Reason cell", () => {
    const reason = "push accepted";
    stubHooks([makeDelivery({ reason })]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonCell = screen.getByTitle(reason);
    // The cell must be hidden on xs and visible from sm upward
    expect(reasonCell.classList.contains("hidden")).toBe(true);
    expect(reasonCell.classList.contains("sm:table-cell")).toBe(true);
  });

  it("applies hidden sm:table-cell visibility classes to the Reason header", () => {
    stubHooks([makeDelivery()]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonHeader = screen.getByText("Reason", { selector: "th" });
    expect(reasonHeader.classList.contains("hidden")).toBe(true);
    expect(reasonHeader.classList.contains("sm:table-cell")).toBe(true);
  });

  it("renders the reason text content inside the cell", () => {
    const reason = "signature valid – accepted";
    stubHooks([makeDelivery({ reason })]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    const reasonCell = screen.getByTitle(reason);
    expect(reasonCell.textContent).toBe(reason);
  });

  it("renders a reason cell for every delivery row in a mixed-status list", () => {
    const deliveries: WebhookDelivery[] = [
      makeDelivery({ id: "d1", status: "accepted", reason: "reason-accepted" }),
      makeDelivery({ id: "d2", status: "rejected", reason: "reason-rejected" }),
      makeDelivery({ id: "d3", status: "ignored", reason: "reason-ignored" }),
    ];
    stubHooks(deliveries);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    for (const d of deliveries) {
      expect(screen.getByTitle(d.reason)).toBeDefined();
    }
  });

  it("shows the delivery table when there is at least one delivery", () => {
    stubHooks([makeDelivery()]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    expect(screen.getByRole("table")).toBeDefined();
  });

  it("shows an empty-state message and no table when there are no deliveries", () => {
    stubHooks([]);

    render(<WebhookSetupCard repository={GITHUB_REPO} />);

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText(/No deliveries yet/i)).toBeDefined();
  });

  it("does not render the Reason column at all when the repo is not GitHub", () => {
    const nonGitHubRepo: Repository = { ...GITHUB_REPO, source: "zip" };
    stubHooks([]);

    render(<WebhookSetupCard repository={nonGitHubRepo} />);

    expect(screen.queryByText("Reason", { selector: "th" })).toBeNull();
  });
});
