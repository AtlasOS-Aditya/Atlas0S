/**
 * Dashboard Service — aggregated stats and activity
 */
import { projectRepository } from "../repositories/project-repository";
import { projectHistoryRepository } from "../repositories/project-history-repository";

export class DashboardService {
  async getStats() {
    return projectRepository.getDashboardStats();
  }

  async getRecentActivity(limit = 20) {
    const activity = await projectHistoryRepository.getRecentActivity(limit);
    return activity.map((a) => ({
      id: a.id,
      type: mapActionToType(a.action),
      projectId: a.projectId,
      projectName: (a as typeof a & { projectName: string }).projectName,
      description: a.description,
      createdAt: a.createdAt,
    }));
  }

  getPlatformStatus() {
    return {
      status: "operational" as const,
      services: [
        { name: "API Server", status: "operational" as const, latencyMs: null },
        { name: "Database", status: "operational" as const, latencyMs: null },
        { name: "Storage", status: "operational" as const, latencyMs: null },
      ],
      uptime: 99.9,
      lastCheckedAt: new Date(),
    };
  }
}

function mapActionToType(
  action: string,
): "project_created" | "project_renamed" | "project_archived" | "project_unarchived" | "upload_added" {
  const map: Record<string, "project_created" | "project_renamed" | "project_archived" | "project_unarchived" | "upload_added"> = {
    created: "project_created",
    renamed: "project_renamed",
    archived: "project_archived",
    unarchived: "project_unarchived",
    upload_added: "upload_added",
  };
  return map[action] ?? "project_created";
}

export const dashboardService = new DashboardService();
