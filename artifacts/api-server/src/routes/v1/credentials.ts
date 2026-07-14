import { Router } from "express";
import { credentialService } from "../../credential-vault/credential-service";

const router = Router();

// GET /api/v1/credentials
router.get("/", async (_req, res) => {
  try {
    const list = await credentialService.list();
    res.json({ success: true, data: list });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// GET /api/v1/credentials/:id
router.get("/:id", async (req, res) => {
  try {
    const cred = await credentialService.get(req.params.id);
    if (!cred) {
      res.status(404).json({ success: false, error: "Credential not found" });
      return;
    }
    res.json({ success: true, data: cred });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// POST /api/v1/credentials
router.post("/", async (req, res) => {
  try {
    const { name, provider, value } = req.body as {
      name?: string;
      provider?: string;
      value?: string;
    };
    if (!name || !provider || !value) {
      res.status(400).json({ success: false, error: "name, provider, and value are required" });
      return;
    }
    const validProviders = ["github", "vercel", "render", "neon"];
    if (!validProviders.includes(provider)) {
      res.status(400).json({ success: false, error: `provider must be one of: ${validProviders.join(", ")}` });
      return;
    }
    const cred = await credentialService.create({
      name,
      provider: provider as "github" | "vercel" | "render" | "neon",
      value,
    });
    res.status(201).json({ success: true, data: cred });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// PUT /api/v1/credentials/:id
router.put("/:id", async (req, res) => {
  try {
    const { name, value } = req.body as { name?: string; value?: string };
    const updated = await credentialService.update(req.params.id, { name, value });
    if (!updated) {
      res.status(404).json({ success: false, error: "Credential not found" });
      return;
    }
    res.json({ success: true, data: updated });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// DELETE /api/v1/credentials/:id
router.delete("/:id", async (req, res) => {
  try {
    const deleted = await credentialService.delete(req.params.id);
    if (!deleted) {
      res.status(404).json({ success: false, error: "Credential not found" });
      return;
    }
    res.json({ success: true, message: "Credential deleted" });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

// POST /api/v1/credentials/:id/test
router.post("/:id/test", async (req, res) => {
  try {
    const result = await credentialService.testConnection(req.params.id);
    res.json({ success: true, data: result });
    return;
  } catch (err: unknown) {
    res.status(500).json({ success: false, error: String(err) });
    return;
  }
});

export default router;
