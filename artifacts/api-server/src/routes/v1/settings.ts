/**
 * /api/v1/settings routes
 */
import { Router } from "express";
import { z } from "zod";
import { systemSettingsRepository } from "../../repositories/system-settings-repository";
import { validate, getValidated } from "../../middleware/validate";

const router = Router();

const updateSchema = z.object({
  maxUploadSizeBytes: z.number().int().min(0).optional(),
  allowedFileExtensions: z.array(z.string()).optional(),
  storageQuotaBytes: z.number().int().min(0).optional(),
  maintenanceMode: z.boolean().optional(),
  platformName: z.string().min(1).max(100).optional(),
});

// Get settings
router.get("/", async (_req, res, next) => {
  try {
    const settings = await systemSettingsRepository.get();
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

// Update settings
router.patch("/", validate(updateSchema), async (req, res, next) => {
  try {
    const body = getValidated<z.infer<typeof updateSchema>>(req, "body");
    const updated = await systemSettingsRepository.update(body);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
