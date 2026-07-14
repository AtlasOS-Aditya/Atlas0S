/**
 * /api/v1/projects routes
 */
import { Router } from "express";
import multer from "multer";
import { projectService } from "../../services/project-service";
import { uploadService } from "../../services/upload-service";
import { projectHistoryRepository } from "../../repositories/project-history-repository";
import { uploadRateLimiter } from "../../middleware/security";
import { validate, getValidated } from "../../middleware/validate";
import { z } from "zod";

const router = Router();

const createSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).nullable().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).nullable().optional(),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 300 * 1024 * 1024 }, // 300MB
  fileFilter(_req, file, cb) {
    if (file.originalname.toLowerCase().endsWith(".zip")) {
      cb(null, true);
    } else {
      cb(new Error("Only ZIP files are allowed"));
    }
  },
});

// List projects
router.get("/", async (req, res, next) => {
  try {
    const status = (req.query["status"] as string) ?? "active";
    const page = Math.max(1, Number(req.query["page"] ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query["limit"] ?? 20)));
    const validStatus =
      status === "archived" || status === "all" ? status : "active";
    const result = await projectService.listProjects({ status: validStatus, page, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Create project
router.post("/", validate(createSchema), async (req, res, next) => {
  try {
    const body = getValidated<z.infer<typeof createSchema>>(req, "body");
    const project = await projectService.createProject(body);
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// Get project
router.get("/:id", async (req, res, next) => {
  try {
    const project = await projectService.getProject(req.params.id!);
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// Update project
router.patch("/:id", validate(updateSchema), async (req, res, next) => {
  try {
    const body = getValidated<z.infer<typeof updateSchema>>(req, "body");
    const project = await projectService.updateProject(req.params["id"] as string, body);
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// Delete project
router.delete("/:id", async (req, res, next) => {
  try {
    await projectService.deleteProject(req.params.id!);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// Archive project
router.post("/:id/archive", async (req, res, next) => {
  try {
    const project = await projectService.archiveProject(req.params.id!);
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// Unarchive project
router.post("/:id/unarchive", async (req, res, next) => {
  try {
    const project = await projectService.unarchiveProject(req.params.id!);
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// Get project files (file tree)
router.get("/:id/files", async (req, res, next) => {
  try {
    await projectService.getProject(req.params.id!);
    const tree = await uploadService.getProjectFileTree(req.params.id!);
    res.json(tree);
  } catch (err) {
    next(err);
  }
});

// Get project history
router.get("/:id/history", async (req, res, next) => {
  try {
    await projectService.getProject(req.params.id!);
    const page = Math.max(1, Number(req.query["page"] ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query["limit"] ?? 20)));
    const result = await projectHistoryRepository.listByProject(req.params.id!, page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Upload ZIP
router.post(
  "/:id/upload",
  uploadRateLimiter,
  // Run multer, catch its errors before they hit the generic handler
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        // multer errors have a `code` property (e.g. LIMIT_FILE_SIZE)
        const isMulter = err instanceof multer.MulterError;
        if (isMulter && err.code === "LIMIT_FILE_SIZE") {
          res.status(413).json({
            error: { code: "FILE_TOO_LARGE", message: "File exceeds the 300 MB limit." },
          });
          return;
        }
        if (isMulter) {
          res.status(400).json({
            error: { code: err.code, message: err.message },
          });
          return;
        }
        next(err);
        return;
      }
      next();
    });
  },
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: { code: "NO_FILE", message: "No file uploaded" } });
        return;
      }
      const result = await uploadService.processZipUpload(req.params["id"] as string, req.file);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
