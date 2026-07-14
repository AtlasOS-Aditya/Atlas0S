/**
 * DeploymentReadinessService — public façade
 *
 * Orchestrates: AI context → analyze → questions → summary → persist
 */
import { v4 as uuidv4 } from "uuid";
import { logger } from "../lib/logger";
import { aiEngineService } from "../ai-engine/ai-engine-service";
import { readinessAnalyzer } from "./readiness-analyzer";
import { questionGenerator } from "./question-generator";
import { missingInfoDetector } from "./missing-info-detector";
import { deploymentSummaryBuilder } from "./deployment-summary-builder";
import { deploymentReadinessRepository as repo } from "./deployment-readiness-repository";
import type {
  ReadinessReport,
  ReadinessQuestion,
  DeploymentSummary,
  MissingInfo,
  DeploymentReadinessResult,
} from "./types";

export class DeploymentReadinessService {
  /**
   * Run a full readiness analysis for a project.
   * Loads the AI context, scores readiness, generates questions, builds summary.
   * Persists everything and returns the full result.
   */
  async analyze(projectId: string): Promise<DeploymentReadinessResult> {
    const ctx = await aiEngineService.getContext(projectId);

    // Load existing answers so we don't regenerate answered questions
    const existingQs = await repo.findQuestionsByProject(projectId);
    const answerMap: Record<string, string> = {};
    for (const q of existingQs.filter(q => q.answered && q.answer)) {
      answerMap[q.id] = q.answer!;
    }

    const reportId = uuidv4();

    // 1. Readiness report
    const report = readinessAnalyzer.analyze(reportId, projectId, ctx, answerMap);

    // 2. Smart questions (only unanswered categories)
    const existingAnswers = existingQs.map(q => ({
      category: q.category,
      answered: q.answered,
      answer:   q.answer,
    }));
    const questions = questionGenerator.generate(projectId, reportId, ctx, existingAnswers);

    // 3. Missing info
    const missingInfo = missingInfoDetector.detect(ctx, existingAnswers);

    // 4. Deployment summary
    const summary = deploymentSummaryBuilder.build(
      projectId,
      reportId,
      report.overallScore,
      ctx,
      existingAnswers,
    );

    // 5. Persist
    await repo.saveReport(report);
    await repo.saveQuestions(questions);
    await repo.saveSummary(summary);

    logger.info(
      { projectId, reportId, score: report.overallScore, questions: questions.length },
      "Deployment readiness analyzed",
    );

    // Merge newly generated questions with existing answered ones for the response
    const allQuestions = [
      ...existingQs.filter(q => q.answered),
      ...questions,
    ];

    return { report, questions: allQuestions, summary, missingInfo };
  }

  /** Get the latest stored readiness report */
  async getReport(projectId: string): Promise<ReadinessReport | null> {
    return repo.findLatestReport(projectId);
  }

  /** Get the latest stored checklist (report items flattened) */
  async getChecklist(projectId: string): Promise<ReadinessReport["checklist"]> {
    const report = await repo.findLatestReport(projectId);
    return report?.checklist ?? [];
  }

  /** Get all questions for a project (answered + pending) */
  async getQuestions(projectId: string): Promise<ReadinessQuestion[]> {
    return repo.findQuestionsByProject(projectId);
  }

  /** Submit an answer to a specific question, then re-analyze */
  async answerQuestion(
    projectId:  string,
    questionId: string,
    answer:     string,
  ): Promise<DeploymentReadinessResult> {
    await repo.answerQuestion(questionId, answer);
    // Re-analyze with the new answer factored in
    return this.analyze(projectId);
  }

  /** Get the latest deployment summary */
  async getSummary(projectId: string): Promise<DeploymentSummary | null> {
    return repo.findLatestSummary(projectId);
  }
}

export const deploymentReadinessService = new DeploymentReadinessService();
