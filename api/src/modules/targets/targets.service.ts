import { prisma } from '../../lib/prisma';
import { badRequest, notFound, unauthorized } from '../../lib/errors';
import { evaluateAchievementsForUser } from '../achievements/achievements.service';
import { formatTaskWithDependencies } from '../tasks/tasks.service';
import { generateStructuredJson } from '../ai/ai.service';
import {
  aiAutoTasksOutputSchema,
  type AutoGeneratePreviewInput,
  type ConfirmAutoTaskItem,
  type CreateTargetInput,
  type UpdateTargetInput,
} from './targets.schema';

/**
 * Targets service — Phase 4.
 *
 * Auto-completion rule:
 *   • If the target has zero sub-tasks, leave its status alone — an empty
 *     target should not auto-complete the moment it's created.
 *   • Otherwise, mark COMPLETED iff every sub-task isCompleted; otherwise
 *     INCOMPLETE.
 *
 * The `recomputeTargetStatus` helper is exported because the tasks
 * service calls it whenever a sub-task toggles — keeping the rule in one
 * place avoids drift between the two entry points.
 */

async function ensureOwnTarget(userId: string, targetId: string) {
  const target = await prisma.target.findUnique({
    where: { id: targetId },
    select: { id: true, userId: true },
  });
  if (!target) throw notFound('Target not found');
  if (target.userId !== userId) throw unauthorized('Not your target');
  return target;
}

export async function listTargets(userId: string) {
  return prisma.target.findMany({
    where: { userId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

/**
 * Phase 5 helper — list targets with sub-task progress counts so the
 * Dashboard / My Progress endpoints don't have to re-derive the percent
 * rule in three places. The rule matches the rest of the service:
 *   • target with 0 sub-tasks  → percent = 0  (never auto-completes)
 *   • otherwise                 → percent = round(doneTotal / taskTotal * 100)
 */
export async function getTargetsWithProgress(userId: string) {
  const rows = await prisma.target.findMany({
    where: { userId },
    select: {
      id: true,
      userId: true,
      title: true,
      description: true,
      deadline: true,
      priority: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { tasks: true } },
      tasks: { select: { isCompleted: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });

  return rows.map((t) => {
    const taskTotal = t._count.tasks;
    const doneTotal = t.tasks.filter((x) => x.isCompleted).length;
    const percent =
      taskTotal === 0 ? 0 : Math.round((doneTotal / taskTotal) * 100);
    // Strip the heavy Prisma `_count` / `tasks` arrays from the response —
    // the frontend only needs the derived totals.
    const { _count, tasks, ...rest } = t;
    void _count;
    void tasks;
    return { ...rest, taskTotal, doneTotal, percent };
  });
}

export async function getTarget(userId: string, targetId: string) {
  await ensureOwnTarget(userId, targetId);
  const target = await prisma.target.findUnique({
    where: { id: targetId },
    include: {
      tasks: {
        include: {
          prerequisites: {
            include: {
              prerequisiteTask: {
                select: {
                  id: true,
                  title: true,
                  isCompleted: true,
                  priority: true,
                  targetId: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          dependents: {
            include: {
              dependentTask: {
                select: { id: true, title: true, isCompleted: true },
              },
            },
          },
        },
        orderBy: [{ isCompleted: 'asc' }, { createdAt: 'desc' }],
      },
    },
  });
  if (!target) return null;
  return {
    ...target,
    tasks: target.tasks.map(formatTaskWithDependencies),
  };
}

export async function createTarget(userId: string, input: CreateTargetInput) {
  // Zod already guarantees `subTasks` is present with at least 1 row.
  // We re-check defensively so this contract survives a future schema refactor.
  const seeds = input.subTasks ?? [];
  if (seeds.length === 0) {
    throw badRequest('A target needs at least one sub-task');
  }

  const priority = input.priority ?? 'MEDIUM';

  // Create the target + its first batch of sub-tasks + any dependencies atomically
  // so we never end up with a "childless" target on disk if anything fails.
  const target = await prisma.$transaction(async (tx) => {
    const t = await tx.target.create({
      data: {
        userId,
        title: input.title,
        description: input.description ?? null,
        deadline: input.deadline ?? null,
        priority,
      },
    });

    const createdTasks: Array<{ id: string; order: number }> = [];
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const orderNum = s.order ?? i + 1;
      const createdTask = await tx.task.create({
        data: {
          userId,
          targetId: t.id,
          title: s.title,
          description: s.description ?? null,
          deadline: s.deadline ?? null,
          priority: s.priority ?? priority,
          isCompleted: false,
        },
        select: { id: true },
      });
      createdTasks.push({ id: createdTask.id, order: orderNum });
    }

    const idByOrder = new Map(createdTasks.map((ct) => [ct.order, ct.id]));
    const depEdges: Array<{ dependentTaskId: string; prerequisiteTaskId: string }> = [];
    const seenEdges = new Set<string>();

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const depOrder = s.order ?? i + 1;
      const dependentTaskId = createdTasks[i].id;
      for (const prereqOrder of s.dependsOnOrders ?? []) {
        if (prereqOrder >= depOrder) continue; // enforce acyclic DAG order
        const prerequisiteTaskId = idByOrder.get(prereqOrder);
        if (!prerequisiteTaskId || prerequisiteTaskId === dependentTaskId) continue;
        const key = `${dependentTaskId}:${prerequisiteTaskId}`;
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
        depEdges.push({ dependentTaskId, prerequisiteTaskId });
      }
    }

    if (depEdges.length > 0) {
      await tx.taskDependency.createMany({
        data: depEdges,
        skipDuplicates: true,
      });
    }

    return t;
  });

  return target;
}

export async function updateTarget(
  userId: string,
  targetId: string,
  input: UpdateTargetInput,
) {
  await ensureOwnTarget(userId, targetId);
  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.deadline !== undefined) data.deadline = input.deadline;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.status !== undefined) data.status = input.status;

  const updated = await prisma.target.update({
    where: { id: targetId },
    data,
  });
  if (input.status === 'COMPLETED') {
    await evaluateAchievementsForUser(userId).catch(() => {});
  }
  return updated;
}

export async function deleteTarget(userId: string, targetId: string) {
  await ensureOwnTarget(userId, targetId);
  // Cascade-delete is wired in the Prisma schema (Task → Target onDelete
  // Cascade) so sub-tasks will be cleaned up automatically.
  await prisma.target.delete({ where: { id: targetId } });
  return { ok: true };
}

/**
 * Recompute a target's COMPLETED/INCOMPLETE flag based on its sub-tasks.
 * Called from the tasks service whenever a sub-task toggles completion.
 *
 * Returns the target's new status (or null if it has no sub-tasks — in
 * which case we don't touch the status field).
 */
export async function recomputeTargetStatus(targetId: string) {
  const tasks = await prisma.task.findMany({
    where: { targetId },
    select: { isCompleted: true },
  });

  // No sub-tasks? Leave the user-set status alone.
  if (tasks.length === 0) return null;

  const allDone = tasks.every((t) => t.isCompleted);
  const newStatus = allDone ? 'COMPLETED' : 'INCOMPLETE';

  const target = await prisma.target.update({
    where: { id: targetId },
    data: { status: newStatus },
    select: { userId: true },
  });
  if (newStatus === 'COMPLETED') {
    await evaluateAchievementsForUser(target.userId).catch(() => {});
  }
  return newStatus;
}

/* ───────────────────── AI Auto Add Tasks (Edith) ───────────────────── */

export type GeneratedSubTaskPreview = {
  order: number;
  title: string;
  description: string;
  suggestedDeadline: string | null;
  suggestedPriority: 'HIGH' | 'MEDIUM' | 'LOW';
  estimatedDuration: string | null;
  dependsOnOrders: number[];
};

export async function autoGenerateTasksPreview(
  userId: string,
  input: AutoGeneratePreviewInput,
  targetId?: string,
): Promise<{
  deadlineWarning: string | null;
  tasks: GeneratedSubTaskPreview[];
}> {
  let targetTitle = input.title?.trim() || '';
  let targetDesc = input.description?.trim() || '';
  let targetDeadline: Date | null = input.deadline ?? null;
  let targetPriority: 'HIGH' | 'MEDIUM' | 'LOW' = input.priority ?? 'MEDIUM';
  let existingSubTaskTitles: string[] = [];

  if (targetId) {
    const existing = await prisma.target.findUnique({
      where: { id: targetId },
      include: {
        tasks: { select: { title: true } },
      },
    });
    if (!existing) throw notFound('Target not found');
    if (existing.userId !== userId) throw unauthorized('Not your target');

    targetTitle = targetTitle || existing.title;
    targetDesc = targetDesc || existing.description || '';
    targetDeadline = targetDeadline ?? existing.deadline;
    targetPriority = input.priority ?? existing.priority;
    existingSubTaskTitles = existing.tasks.map((t) => t.title);
  }

  if (!targetTitle) {
    throw badRequest('Please enter a Target Title before generating tasks.');
  }

  const now = new Date();
  const [recentUserTasks, roadmaps] = await Promise.all([
    prisma.task.findMany({
      where: { userId, isCompleted: false },
      select: { title: true },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
    prisma.skillRoadmap.findMany({
      where: { userId },
      select: { title: true, desiredSkill: true },
      orderBy: { updatedAt: 'desc' },
      take: 3,
    }),
  ]);

  const systemPrompt = `You are Edith, the AI goal-planning architect for Progress Copilot.
Break down the user's Target into a realistic, sequential, non-duplicate list of actionable tasks.

RULES:
1. Generate a reasonable number of tasks based on complexity (typically 3-5 for simple targets, 5-9 for larger goals). Do NOT pad simple targets with unnecessary tasks.
2. Order tasks logically from foundational steps to final execution.
3. Include "dependsOnOrders" (earlier task order numbers only, e.g. [1] or [1, 2]) ONLY where a clear prerequisite exists. Never create self-dependencies or cycles.
4. Deadline rules:
   - If targetDeadline is null: return "suggestedDeadline": null for every task. NEVER invent a target deadline.
   - If targetDeadline is set: distribute task deadlines realistically between today and targetDeadline in YYYY-MM-DD format. NEVER assign a deadline after targetDeadline.
   - If targetDeadline is unrealistically short for the scope (e.g., past date or < 2 days for a multi-week goal), set "deadlineWarning" to a clear, helpful warning string. Otherwise "deadlineWarning": null.
5. Avoid duplicating any existing sub-tasks already on this target.
6. Return ONLY valid JSON matching:
{
  "deadlineWarning": null,
  "tasks": [
    {
      "order": 1,
      "title": "concise task title",
      "description": "1-2 sentence actionable description",
      "suggestedDeadline": "YYYY-MM-DD or null",
      "suggestedPriority": "HIGH | MEDIUM | LOW",
      "estimatedDuration": "e.g. 2 hours",
      "dependsOnOrders": []
    }
  ]
}`;

  const userPrompt = JSON.stringify({
    currentDate: now.toISOString().slice(0, 10),
    target: {
      title: targetTitle,
      description: targetDesc || null,
      deadline: targetDeadline ? targetDeadline.toISOString().slice(0, 10) : null,
      priority: targetPriority,
    },
    existingSubTasksOnTarget: existingSubTaskTitles,
    otherPendingUserTasks: recentUserTasks.map((t) => t.title),
    userSkillRoadmaps: roadmaps,
  });

  let rawJson: unknown;
  try {
    rawJson = await generateStructuredJson(systemPrompt, userPrompt, 22000);
  } catch (err: any) {
    throw badRequest(
      `Edith could not generate tasks right now (${err?.message || 'AI error'}). You can add tasks manually.`,
    );
  }

  const parsed = aiAutoTasksOutputSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw badRequest(
      'Edith returned an incomplete task breakdown. Please try regenerating or add tasks manually.',
    );
  }

  const existingTitleSet = new Set(
    existingSubTaskTitles.map((t) => t.trim().toLowerCase()),
  );
  const seenTitles = new Set<string>();

  // Filter duplicates and normalize order 1..N while remapping dependsOnOrders
  const filteredRaw = parsed.data.tasks
    .sort((a, b) => a.order - b.order)
    .filter((t) => {
      const key = t.title.trim().toLowerCase();
      if (!key || existingTitleSet.has(key) || seenTitles.has(key)) return false;
      seenTitles.add(key);
      return true;
    });

  if (filteredRaw.length === 0) {
    throw badRequest(
      'All suggested tasks already exist on this target. Try editing the target description or adding tasks manually.',
    );
  }

  const orderRemap = new Map<number, number>();
  filteredRaw.forEach((t, idx) => orderRemap.set(t.order, idx + 1));

  const targetDeadlineMs = targetDeadline ? targetDeadline.getTime() : null;

  const tasks: GeneratedSubTaskPreview[] = filteredRaw.map((t, idx) => {
    const newOrder = idx + 1;
    let cleanDeadline: string | null = null;
    if (targetDeadline && t.suggestedDeadline) {
      const d = new Date(t.suggestedDeadline);
      if (!Number.isNaN(d.getTime())) {
        const clamped =
          targetDeadlineMs && d.getTime() > targetDeadlineMs ? targetDeadline : d;
        cleanDeadline = clamped.toISOString().slice(0, 10);
      }
    }

    const cleanDeps = Array.from(
      new Set(
        (t.dependsOnOrders ?? [])
          .map((oldOrd) => orderRemap.get(oldOrd))
          .filter((mapped): mapped is number => Boolean(mapped && mapped < newOrder)),
      ),
    );

    return {
      order: newOrder,
      title: t.title,
      description: t.description,
      suggestedDeadline: cleanDeadline,
      suggestedPriority: t.suggestedPriority ?? targetPriority,
      estimatedDuration: t.estimatedDuration ?? null,
      dependsOnOrders: cleanDeps,
    };
  });

  // Deterministic unrealistic deadline check if AI didn't already flag it
  let deadlineWarning = parsed.data.deadlineWarning ?? null;
  if (!deadlineWarning && targetDeadline) {
    const daysLeft = (targetDeadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (daysLeft < 0) {
      deadlineWarning = 'This target deadline is in the past. Consider updating the deadline.';
    } else if (daysLeft < 1 && tasks.length > 2) {
      deadlineWarning = `Only ${Math.max(0, Math.round(daysLeft * 24))} hours remain for ${tasks.length} tasks — consider extending the target deadline.`;
    }
  }

  return { deadlineWarning, tasks };
}

/**
 * Persist user-confirmed auto-generated tasks onto an existing Target
 * along with their TaskDependency edges. Does NOT award points.
 */
export async function confirmAutoGeneratedTasks(
  userId: string,
  targetId: string,
  items: ConfirmAutoTaskItem[],
) {
  const target = await prisma.target.findUnique({
    where: { id: targetId },
    select: { id: true, userId: true, priority: true, deadline: true },
  });
  if (!target) throw notFound('Target not found');
  if (target.userId !== userId) throw unauthorized('Not your target');

  const createdTasks = await prisma.$transaction(async (tx) => {
    const ordered = [...items].sort((a, b) => a.order - b.order);
    const idByOrder = new Map<number, string>();
    const created: Array<{ id: string; order: number }> = [];

    for (const item of ordered) {
      let cleanDeadline = item.deadline ?? null;
      if (cleanDeadline && target.deadline && cleanDeadline.getTime() > target.deadline.getTime()) {
        cleanDeadline = target.deadline;
      }

      const t = await tx.task.create({
        data: {
          userId,
          targetId,
          title: item.title,
          description: item.description ?? null,
          deadline: cleanDeadline,
          priority: item.priority ?? target.priority,
          isCompleted: false,
        },
        select: { id: true },
      });
      idByOrder.set(item.order, t.id);
      created.push({ id: t.id, order: item.order });
    }

    const depEdges: Array<{ dependentTaskId: string; prerequisiteTaskId: string }> = [];
    const seen = new Set<string>();
    for (const item of ordered) {
      const dependentTaskId = idByOrder.get(item.order);
      if (!dependentTaskId) continue;
      for (const prereqOrder of item.dependsOnOrders ?? []) {
        if (prereqOrder >= item.order) continue; // guarantee acyclic
        const prerequisiteTaskId = idByOrder.get(prereqOrder);
        if (!prerequisiteTaskId || prerequisiteTaskId === dependentTaskId) continue;
        const key = `${dependentTaskId}:${prerequisiteTaskId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        depEdges.push({ dependentTaskId, prerequisiteTaskId });
      }
    }

    if (depEdges.length > 0) {
      await tx.taskDependency.createMany({
        data: depEdges,
        skipDuplicates: true,
      });
    }

    return created;
  });

  await recomputeTargetStatus(targetId);
  const updatedTarget = await getTarget(userId, targetId);
  return {
    addedCount: createdTasks.length,
    target: updatedTarget,
  };
}