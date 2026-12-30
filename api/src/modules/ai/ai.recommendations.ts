import { prisma } from '../../lib/prisma';
import { generateStructuredJson } from './ai.service';
import {
  aiTaskRecommendationsOutputSchema,
  type AiRecommendationItem,
} from './ai.schema';

export type TaskRecommendation = {
  taskId: string;
  recommendedRank: number;
  reason: string;
  urgencyLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  recommendationType:
    | 'DEADLINE_URGENT'
    | 'PREREQUISITE_UNLOCKER'
    | 'HIGH_IMPACT'
    | 'QUICK_WIN'
    | 'BALANCED';
  title: string;
  description: string | null;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  deadline: string | null;
  target: {
    id: string;
    title: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    deadline: string | null;
  } | null;
  dependencyStatus: 'AVAILABLE';
  completedPrerequisiteCount: number;
  unlocksCount: number;
};

export type TaskRecommendationsResult = {
  source: 'EDITH_AI' | 'FALLBACK' | 'EMPTY' | 'ALL_BLOCKED';
  generatedAt: string;
  workload: {
    totalPending: number;
    availableCount: number;
    blockedCount: number;
    highPriorityCount: number;
    dueSoonCount: number;
  };
  recommendations: TaskRecommendation[];
};

// Optional short-lived in-memory cache for GET /api/ai/task-recommendations (no DB bloat)
const recommendationCache = new Map<string, TaskRecommendationsResult>();

const PRIORITY_WEIGHT: Record<'HIGH' | 'MEDIUM' | 'LOW', number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function computeDeterministicRecommendations(
  availableTasks: Array<{
    id: string;
    title: string;
    description: string | null;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    deadline: Date | null;
    target: {
      id: string;
      title: string;
      priority: 'HIGH' | 'MEDIUM' | 'LOW';
      deadline: Date | null;
    } | null;
    completedPrerequisiteCount: number;
    unlocksCount: number;
  }>,
): TaskRecommendation[] {
  const now = Date.now();
  const scored = availableTasks.map((t) => {
    const effectiveDeadline = t.deadline ?? t.target?.deadline ?? null;
    const hoursLeft = effectiveDeadline
      ? (effectiveDeadline.getTime() - now) / (1000 * 60 * 60)
      : null;

    let urgencyScore = 0;
    let urgencyLevel: TaskRecommendation['urgencyLevel'] = 'MEDIUM';
    let recommendationType: TaskRecommendation['recommendationType'] = 'BALANCED';
    const reasons: string[] = [];

    if (hoursLeft !== null) {
      if (hoursLeft <= 0) {
        urgencyScore += 60;
        urgencyLevel = 'CRITICAL';
        recommendationType = 'DEADLINE_URGENT';
        reasons.push('its deadline has already passed');
      } else if (hoursLeft <= 48) {
        urgencyScore += 45;
        urgencyLevel = 'CRITICAL';
        recommendationType = 'DEADLINE_URGENT';
        reasons.push('it has an urgent upcoming deadline');
      } else if (hoursLeft <= 168) {
        urgencyScore += 25;
        urgencyLevel = 'HIGH';
        recommendationType = 'DEADLINE_URGENT';
        reasons.push('its deadline is within the next 7 days');
      }
    }

    if (t.unlocksCount > 0) {
      urgencyScore += t.unlocksCount * 18;
      if (recommendationType === 'BALANCED') {
        recommendationType = 'PREREQUISITE_UNLOCKER';
      }
      reasons.push(
        `completing it unlocks ${t.unlocksCount} dependent task${t.unlocksCount > 1 ? 's' : ''}`,
      );
    }

    urgencyScore += PRIORITY_WEIGHT[t.priority] * 8;
    if (t.priority === 'HIGH') {
      if (urgencyLevel === 'MEDIUM') urgencyLevel = 'HIGH';
      if (recommendationType === 'BALANCED') recommendationType = 'HIGH_IMPACT';
      reasons.push('it is marked HIGH priority');
    }

    if (t.target) {
      urgencyScore += PRIORITY_WEIGHT[t.target.priority] * 5;
      if (t.target.priority === 'HIGH') {
        reasons.push(`it advances your HIGH-priority target "${t.target.title}"`);
      }
    }

    if (t.completedPrerequisiteCount > 0) {
      reasons.push('all prerequisite tasks are completed');
    }

    if (reasons.length === 0) {
      reasons.push('it is ready to execute with no blocking dependencies');
    }

    return {
      task: t,
      score: urgencyScore,
      urgencyLevel,
      recommendationType,
      reason: `Recommended because ${reasons.join(' and ')}.`,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 5).map((item, idx) => ({
    taskId: item.task.id,
    recommendedRank: idx + 1,
    reason: item.reason,
    urgencyLevel: item.urgencyLevel,
    recommendationType: item.recommendationType,
    title: item.task.title,
    description: item.task.description,
    priority: item.task.priority,
    deadline: (item.task.deadline ?? item.task.target?.deadline)?.toISOString() ?? null,
    target: item.task.target
      ? {
          id: item.task.target.id,
          title: item.task.target.title,
          priority: item.task.target.priority,
          deadline: item.task.target.deadline?.toISOString() ?? null,
        }
      : null,
    dependencyStatus: 'AVAILABLE',
    completedPrerequisiteCount: item.task.completedPrerequisiteCount,
    unlocksCount: item.task.unlocksCount,
  }));
}

export async function generateTaskRecommendations(
  userId: string,
): Promise<TaskRecommendationsResult> {
  const pendingTasks = await prisma.task.findMany({
    where: { userId, isCompleted: false },
    include: {
      target: {
        select: { id: true, title: true, priority: true, deadline: true },
      },
      prerequisites: {
        include: {
          prerequisiteTask: {
            select: { id: true, title: true, isCompleted: true },
          },
        },
      },
      dependents: {
        include: {
          dependentTask: {
            select: { id: true, isCompleted: true },
          },
        },
      },
      roadmapTask: {
        select: { estimatedTime: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  });

  const now = new Date();
  const totalPending = pendingTasks.length;

  const available = pendingTasks.filter((t) =>
    t.prerequisites.every((p) => p.prerequisiteTask.isCompleted),
  );
  const blockedCount = totalPending - available.length;
  const highPriorityCount = pendingTasks.filter((t) => t.priority === 'HIGH').length;
  const dueSoonCount = pendingTasks.filter((t) => {
    const d = t.deadline ?? t.target?.deadline;
    return d ? d.getTime() - now.getTime() <= 72 * 60 * 60 * 1000 : false;
  }).length;

  const workload = {
    totalPending,
    availableCount: available.length,
    blockedCount,
    highPriorityCount,
    dueSoonCount,
  };

  if (totalPending === 0) {
    const out: TaskRecommendationsResult = {
      source: 'EMPTY',
      generatedAt: now.toISOString(),
      workload,
      recommendations: [],
    };
    recommendationCache.set(userId, out);
    return out;
  }

  if (available.length === 0) {
    const out: TaskRecommendationsResult = {
      source: 'ALL_BLOCKED',
      generatedAt: now.toISOString(),
      workload,
      recommendations: [],
    };
    recommendationCache.set(userId, out);
    return out;
  }

  const enrichedAvailable = available.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    priority: t.priority,
    deadline: t.deadline,
    target: t.target,
    completedPrerequisiteCount: t.prerequisites.length,
    completedPrerequisiteTitles: t.prerequisites.map((p) => p.prerequisiteTask.title),
    unlocksCount: t.dependents.filter((d) => !d.dependentTask.isCompleted).length,
    estimatedTime: t.roadmapTask?.estimatedTime ?? null,
  }));

  const availableById = new Map(enrichedAvailable.map((t) => [t.id, t]));

  const systemPrompt = `You are Edith, the AI productivity strategist for Progress Copilot.
Analyze the user's AVAILABLE (unblocked, pending) tasks and recommend the top execution order (up to 5 tasks).

RANKING CRITERIA (in order):
1. Urgency of deadlines (overdue or nearest deadline first).
2. Importance of the related target (target priority & target deadline).
3. Task priority (HIGH > MEDIUM > LOW).
4. Dependency impact (tasks that unlock incomplete dependent tasks should be prioritized).
5. Current workload & estimated duration if provided.

STRICT RULES:
- ONLY recommend taskIds from the provided AVAILABLE tasks list.
- NEVER invent deadlines, dependencies, targets, or workload numbers not present in the input.
- Keep each "reason" to 1-2 crisp, factual sentences referencing real task details.
- Return ONLY valid JSON matching:
{
  "recommendations": [
    {
      "taskId": "exact id from input",
      "recommendedRank": 1,
      "reason": "short factual explanation",
      "urgencyLevel": "CRITICAL | HIGH | MEDIUM | LOW",
      "recommendationType": "DEADLINE_URGENT | PREREQUISITE_UNLOCKER | HIGH_IMPACT | QUICK_WIN | BALANCED"
    }
  ]
}`;

  const promptPayload = {
    currentDateUTC: now.toISOString(),
    workload,
    availableTasks: enrichedAvailable.slice(0, 25).map((t) => ({
      taskId: t.id,
      title: t.title,
      description: t.description,
      priority: t.priority,
      deadline: t.deadline?.toISOString() ?? null,
      targetTitle: t.target?.title ?? null,
      targetPriority: t.target?.priority ?? null,
      targetDeadline: t.target?.deadline?.toISOString() ?? null,
      completedPrerequisites: t.completedPrerequisiteTitles,
      unlocksDependentTasksCount: t.unlocksCount,
      estimatedTime: t.estimatedTime,
    })),
  };

  let recommendations: TaskRecommendation[] = [];
  let source: 'EDITH_AI' | 'FALLBACK' = 'EDITH_AI';

  try {
    const rawJson = await generateStructuredJson(
      systemPrompt,
      JSON.stringify(promptPayload),
      15000,
    );
    const parsed = aiTaskRecommendationsOutputSchema.safeParse(rawJson);
    if (!parsed.success) {
      throw new Error('AI recommendation payload failed schema validation');
    }

    const seenIds = new Set<string>();
    const validItems: AiRecommendationItem[] = [];
    for (const item of parsed.data.recommendations) {
      if (!availableById.has(item.taskId) || seenIds.has(item.taskId)) continue;
      seenIds.add(item.taskId);
      validItems.push(item);
    }

    if (validItems.length === 0) {
      throw new Error('AI returned no valid task IDs');
    }

    validItems.sort((a, b) => a.recommendedRank - b.recommendedRank);
    recommendations = validItems.slice(0, 5).map((item, idx) => {
      const task = availableById.get(item.taskId)!;
      return {
        taskId: task.id,
        recommendedRank: idx + 1,
        reason: item.reason,
        urgencyLevel: item.urgencyLevel,
        recommendationType: item.recommendationType,
        title: task.title,
        description: task.description,
        priority: task.priority,
        deadline: (task.deadline ?? task.target?.deadline)?.toISOString() ?? null,
        target: task.target
          ? {
              id: task.target.id,
              title: task.target.title,
              priority: task.target.priority,
              deadline: task.target.deadline?.toISOString() ?? null,
            }
          : null,
        dependencyStatus: 'AVAILABLE',
        completedPrerequisiteCount: task.completedPrerequisiteCount,
        unlocksCount: task.unlocksCount,
      };
    });
  } catch (err) {
    console.warn(
      '[Edith AI Recommendations] Falling back to deterministic scorer:',
      (err as any)?.message || err,
    );
    source = 'FALLBACK';
    recommendations = computeDeterministicRecommendations(enrichedAvailable);
  }

  const out: TaskRecommendationsResult = {
    source,
    generatedAt: now.toISOString(),
    workload,
    recommendations,
  };
  recommendationCache.set(userId, out);
  return out;
}

export async function getCachedTaskRecommendations(
  userId: string,
): Promise<TaskRecommendationsResult> {
  const cached = recommendationCache.get(userId);
  if (cached) return cached;
  return generateTaskRecommendations(userId);
}
