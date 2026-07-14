/**
 * /api/v1/providers routes
 *
 * GET  /providers                 — list all (filter by type, freeTier, search)
 * GET  /providers/stats           — registry stats
 * GET  /providers/health          — health report (all or by type)
 * GET  /providers/:id             — single provider + capabilities
 * POST /providers/compare         — compare 2+ providers
 * POST /providers/recommend       — recommend for a project profile
 * POST /providers/compatibility   — score providers of a type vs project profile
 * POST /providers/discover        — auto-discover provider needs from dependencies
 */
import { Router } from "express";
import { providerEngineService } from "../../provider-engine/provider-engine-service";
import type { ProviderType, ProjectProfile } from "../../provider-engine/types";

const router = Router();

// ─── List ─────────────────────────────────────────────────────────────────────

router.get("/providers", (req, res, next) => {
  try {
    const { type, freeTier, search, tag } = req.query as {
      type?: ProviderType;
      freeTier?: string;
      search?: string;
      tag?: string;
    };

    let providers;
    if (search) {
      providers = providerEngineService.search(search);
    } else {
      providers = providerEngineService.listProviders({
        type,
        freeTierOnly: freeTier === "true",
        tags:         tag ? [tag] : undefined,
      });
    }

    res.json({ success: true, data: providers, meta: { total: providers.length } });
  } catch (err) { next(err); }
});

// ─── Stats ────────────────────────────────────────────────────────────────────

router.get("/providers/stats", (_req, res, next) => {
  try {
    res.json({ success: true, data: providerEngineService.stats() });
  } catch (err) { next(err); }
});

// ─── Health ───────────────────────────────────────────────────────────────────

router.get("/providers/health", (req, res, next) => {
  try {
    const { type } = req.query as { type?: ProviderType };
    const report = providerEngineService.getHealth(type);
    res.json({ success: true, data: report });
  } catch (err) { next(err); }
});

// ─── Single provider ──────────────────────────────────────────────────────────

router.get("/providers/:id", (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const provider = providerEngineService.getProvider(id);
    if (!provider) {
      res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: `Provider "${id}" not found` } });
      return;
    }

    const capabilities = providerEngineService.getCapabilities(id);
    res.json({ success: true, data: { provider, capabilities } });
  } catch (err) { next(err); }
});

// ─── Compare ─────────────────────────────────────────────────────────────────

router.post("/providers/compare", (req, res, next) => {
  try {
    const { providerIds } = (req.body ?? {}) as { providerIds?: string[] };
    if (!providerIds || providerIds.length < 2) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "providerIds array with at least 2 ids is required" } });
      return;
    }

    const result = providerEngineService.compare(providerIds);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ─── Recommend ───────────────────────────────────────────────────────────────

router.post("/providers/recommend", (req, res, next) => {
  try {
    const { type, profile, topN } = (req.body ?? {}) as {
      type?: ProviderType;
      profile?: ProjectProfile;
      topN?: number;
    };

    if (!type) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "type is required" } });
      return;
    }

    const emptyProfile: ProjectProfile = {
      frameworks: [], languages: [], databases: [],
      hasAuth: false, hasStorage: false, hasAI: false, hasQueue: false, hasCache: false,
    };

    const result = providerEngineService.recommend(type, profile ?? emptyProfile, topN ?? 3);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ─── Compatibility ────────────────────────────────────────────────────────────

router.post("/providers/compatibility", async (req, res, next) => {
  try {
    const { type, profile, save, projectId } = (req.body ?? {}) as {
      type?: ProviderType;
      profile?: ProjectProfile;
      save?: boolean;
      projectId?: string;
    };

    if (!type) {
      res.status(400).json({ success: false, error: { code: "BAD_REQUEST", message: "type is required" } });
      return;
    }

    const emptyProfile: ProjectProfile = {
      frameworks: [], languages: [], databases: [],
      hasAuth: false, hasStorage: false, hasAI: false, hasQueue: false, hasCache: false,
    };

    const scores = providerEngineService.scoreCompatibility(type, profile ?? emptyProfile);

    if (save) {
      await providerEngineService.saveCompatibilityScores(scores, projectId);
    }

    res.json({ success: true, data: scores });
  } catch (err) { next(err); }
});

// ─── Discover ─────────────────────────────────────────────────────────────────

router.post("/providers/discover", (req, res, next) => {
  try {
    const body = (req.body ?? {}) as {
      projectId?: string;
      frameworks?: string[];
      languages?: string[];
      databases?: string[];
      dependencies?: string[];
      budget?: ProjectProfile["budget"];
      region?: string;
    };

    const profile = providerEngineService.buildProfile(body);
    const result  = providerEngineService.discover(profile);

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

export default router;
