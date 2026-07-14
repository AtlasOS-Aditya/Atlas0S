/**
 * Project Service — business logic for project operations
 * Emits domain events via the event bus after each state-changing operation.
 */
import { v4 as uuidv4 } from "uuid";
import { projectRepository } from "../repositories/project-repository";
import { projectHistoryRepository } from "../repositories/project-history-repository";
import { createAppError } from "../middleware/error-handler";
import { eventBus } from "../core/events/event-bus";
import type { Project } from "@workspace/db/schema";

export class ProjectService {
  async listProjects(filter: {
    status?: "active" | "archived" | "all";
    page?: number;
    limit?: number;
  }) {
    return projectRepository.list(filter);
  }

  async getProject(id: string): Promise<Project> {
    const project = await projectRepository.findById(id);
    if (!project) throw createAppError("Project not found", 404, "NOT_FOUND");
    return project;
  }

  async createProject(data: {
    name: string;
    description?: string | null;
  }): Promise<Project> {
    const id = uuidv4();
    const project = await projectRepository.create({
      id,
      name: data.name.trim(),
      description: data.description ?? null,
      status: "active",
    });

    await projectHistoryRepository.create({
      id: uuidv4(),
      projectId: project.id,
      action: "created",
      description: `Project "${project.name}" was created`,
    });

    eventBus.publish({
      type: "ProjectCreated",
      timestamp: new Date(),
      projectId: project.id,
      projectName: project.name,
    });

    return project;
  }

  async updateProject(
    id: string,
    data: { name?: string; description?: string | null },
  ): Promise<Project> {
    const existing = await projectRepository.findById(id);
    if (!existing) throw createAppError("Project not found", 404, "NOT_FOUND");

    const oldName = existing.name;
    const updated = await projectRepository.update(id, {
      name: data.name?.trim() ?? existing.name,
      description:
        data.description !== undefined ? data.description : existing.description,
    });

    if (!updated) throw createAppError("Project not found", 404, "NOT_FOUND");

    const changes: Record<string, unknown> = {};
    if (data.name && data.name !== oldName) {
      changes["name"] = { from: oldName, to: updated.name };
      await projectHistoryRepository.create({
        id: uuidv4(),
        projectId: id,
        action: "renamed",
        description: `Project renamed from "${oldName}" to "${updated.name}"`,
        metadata: { oldName, newName: updated.name },
      });
    }

    if (Object.keys(changes).length > 0) {
      eventBus.publish({
        type: "ProjectUpdated",
        timestamp: new Date(),
        projectId: id,
        projectName: updated.name,
        changes,
      });
    }

    return updated;
  }

  async deleteProject(id: string): Promise<void> {
    const existing = await projectRepository.findById(id);
    if (!existing) throw createAppError("Project not found", 404, "NOT_FOUND");

    const deleted = await projectRepository.delete(id);
    if (!deleted) throw createAppError("Project not found", 404, "NOT_FOUND");

    eventBus.publish({
      type: "ProjectDeleted",
      timestamp: new Date(),
      projectId: id,
      projectName: existing.name,
    });
  }

  async archiveProject(id: string): Promise<Project> {
    const existing = await projectRepository.findById(id);
    if (!existing) throw createAppError("Project not found", 404, "NOT_FOUND");

    const updated = await projectRepository.update(id, { status: "archived" });
    if (!updated) throw createAppError("Project not found", 404, "NOT_FOUND");

    await projectHistoryRepository.create({
      id: uuidv4(),
      projectId: id,
      action: "archived",
      description: `Project "${updated.name}" was archived`,
    });

    eventBus.publish({
      type: "ProjectArchived",
      timestamp: new Date(),
      projectId: id,
      projectName: updated.name,
    });

    return updated;
  }

  async unarchiveProject(id: string): Promise<Project> {
    const existing = await projectRepository.findById(id);
    if (!existing) throw createAppError("Project not found", 404, "NOT_FOUND");

    const updated = await projectRepository.update(id, { status: "active" });
    if (!updated) throw createAppError("Project not found", 404, "NOT_FOUND");

    await projectHistoryRepository.create({
      id: uuidv4(),
      projectId: id,
      action: "unarchived",
      description: `Project "${updated.name}" was unarchived`,
    });

    eventBus.publish({
      type: "ProjectUnarchived",
      timestamp: new Date(),
      projectId: id,
      projectName: updated.name,
    });

    return updated;
  }
}

export const projectService = new ProjectService();
