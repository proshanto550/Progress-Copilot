import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { generateStructuredJson } from '../ai/ai.service';
import {
  aiRoadmapOutputSchema,
  type GenerateRoadmapInput,
  type UpdateRoadmapInput,
  type UpdateStageInput,
} from './skillRoadmaps.schema';

const ROADMAP_SYSTEM_PROMPT = `You are Edith, the expert AI curriculum architect for Progress Copilot.
Your job is to generate a realistic, sequential, deeply actionable Skill Development Roadmap as STRICT JSON ONLY (no markdown, no explanation, no backticks).

CRITICAL RULES:
1. Do NOT assume the user already knows any prerequisite skills they did not explicitly mention in their input or current skill level.
2. Sequence stages strictly from fundamentals to advanced/real-world application based on the user's current level.
3. Tailor pacing, stage estimates, and task sizes realistically to the user's available daily study hours and preferred learning duration.
4. Keep every title concise and every description practical and specific.
5. Generate 4 to 8 sequential learning stages, each with 3 to 6 concrete learning tasks.
6. Return ONLY valid JSON matching this EXACT schema:
{
  "title": "string",
  "description": "string (2-3 sentences)",
  "estimatedTotalDuration": "string (e.g. '16 weeks at 2 hrs/day')",
  "stages": [
    {
      "title": "string",
      "description": "string",
      "estimatedTime": "string (e.g. '2 weeks')",
      "requiredSkills": ["skill1", "skill2"],
      "tasks": [
        {
          "title": "string",
          "description": "string",
          "estimatedTime": "string (e.g. '3 hours')"
        }
      ]
    }
  ]
}`;

const roadmapInclude = {
  stages: {
    orderBy: { order: 'asc' as const },
    include: {
      tasks: {
        orderBy: { order: 'asc' as const },
        include: {
          convertedTask: {
            select: { id: true, title: true, isCompleted: true },
          },
        },
      },
    },
  },
};

function withProgress<
  T extends {
    stages: Array<{
      id: string;
      isCompleted: boolean;
      tasks: Array<{ isCompleted: boolean }>;
    }>;
  },
>(roadmap: T) {
  let totalTasks = 0;
  let completedTasks = 0;

  const stages = roadmap.stages.map((stage) => {
    const stageTotal = stage.tasks.length;
    const stageDone = stage.tasks.filter((tk) => tk.isCompleted).length;
    totalTasks += stageTotal;
    completedTasks += stageDone;
    const progressPercent =
      stageTotal > 0
        ? Math.round((stageDone / stageTotal) * 100)
        : stage.isCompleted
          ? 100
          : 0;

    return {
      ...stage,
      completedTasks: stageDone,
      totalTasks: stageTotal,
      progressPercent,
    };
  });

  const progressPercent =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    ...roadmap,
    stages,
    completedTasks,
    totalTasks,
    progressPercent,
  };
}

export async function generateRoadmap(
  userId: string,
  input: GenerateRoadmapInput,
) {
  const userPrompt = [
    `Desired Skill / Career Goal: ${input.desiredSkill}`,
    `Current Skill Level: ${input.currentLevel}`,
    `Available Study Hours Per Day: ${input.dailyStudyHours} hours/day`,
    `Preferred Learning Duration: ${input.preferredDuration}`,
    `Additional Information (user-provided only — do not assume unlisted skills): ${
      input.additionalInfo?.trim() || 'None provided'
    }`,
  ].join('\n');

  let rawJson: unknown;
  try {
    rawJson = await generateStructuredJson(ROADMAP_SYSTEM_PROMPT, userPrompt, 25000);
  } catch (err: any) {
    throw badRequest(
      `Edith could not generate the roadmap right now (${err?.message || 'AI error'}). Please try again.`,
    );
  }

  const parsed = aiRoadmapOutputSchema.safeParse(rawJson);
  if (!parsed.success) {
    console.error('[SkillRoadmap] AI JSON validation failed:', parsed.error.flatten());
    throw badRequest(
      'The AI returned an incomplete roadmap structure. Please try generating again.',
    );
  }

  const aiData = parsed.data;

  // Note: Do NOT award Productivity Score points merely for generating a roadmap.
  const created = await prisma.skillRoadmap.create({
    data: {
      userId,
      title: aiData.title,
      description: aiData.description,
      desiredSkill: input.desiredSkill,
      currentLevel: input.currentLevel,
      dailyStudyHours: input.dailyStudyHours,
      preferredDuration: input.preferredDuration,
      totalDuration: aiData.estimatedTotalDuration,
      additionalInfo: input.additionalInfo ?? null,
      stages: {
        create: aiData.stages.map((stage, sIdx) => ({
          title: stage.title,
          description: stage.description,
          order: sIdx + 1,
          estimatedTime: stage.estimatedTime,
          requiredSkills: stage.requiredSkills,
          tasks: {
            create: stage.tasks.map((task, tIdx) => ({
              title: task.title,
              description: task.description,
              estimatedTime: task.estimatedTime,
              order: tIdx + 1,
            })),
          },
        })),
      },
    },
    include: roadmapInclude,
  });

  return withProgress(created);
}

export async function listRoadmaps(userId: string) {
  const rows = await prisma.skillRoadmap.findMany({
    where: { userId },
    include: roadmapInclude,
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(withProgress);
}

export async function getRoadmap(userId: string, roadmapId: string) {
  const row = await prisma.skillRoadmap.findFirst({
    where: { id: roadmapId, userId },
    include: roadmapInclude,
  });
  if (!row) throw notFound('Skill roadmap not found');
  return withProgress(row);
}

export async function updateRoadmap(
  userId: string,
  roadmapId: string,
  input: UpdateRoadmapInput,
) {
  const existing = await prisma.skillRoadmap.findFirst({
    where: { id: roadmapId, userId },
    select: { id: true },
  });
  if (!existing) throw notFound('Skill roadmap not found');

  const updated = await prisma.skillRoadmap.update({
    where: { id: roadmapId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.preferredDuration !== undefined
        ? { preferredDuration: input.preferredDuration }
        : {}),
      ...(input.dailyStudyHours !== undefined
        ? { dailyStudyHours: input.dailyStudyHours }
        : {}),
      ...(input.additionalInfo !== undefined
        ? { additionalInfo: input.additionalInfo }
        : {}),
    },
    include: roadmapInclude,
  });

  return withProgress(updated);
}

export async function deleteRoadmap(userId: string, roadmapId: string) {
  const existing = await prisma.skillRoadmap.findFirst({
    where: { id: roadmapId, userId },
    select: { id: true },
  });
  if (!existing) throw notFound('Skill roadmap not found');

  await prisma.skillRoadmap.delete({ where: { id: roadmapId } });
  return { ok: true, id: roadmapId };
}

export async function updateStage(
  userId: string,
  roadmapId: string,
  stageId: string,
  input: UpdateStageInput,
) {
  const stage = await prisma.roadmapStage.findFirst({
    where: { id: stageId, roadmapId, roadmap: { userId } },
    include: { tasks: true },
  });
  if (!stage) throw notFound('Roadmap stage not found');

  // Toggle an individual roadmap task inside the stage and recompute stage completion
  if (input.taskId !== undefined) {
    if (typeof input.taskCompleted !== 'boolean') {
      throw badRequest('taskCompleted boolean is required when toggling a task');
    }
    const targetTask = stage.tasks.find((tk) => tk.id === input.taskId);
    if (!targetTask) throw notFound('Roadmap task not found in this stage');

    await prisma.$transaction(async (tx) => {
      await tx.roadmapTask.update({
        where: { id: targetTask.id },
        data: {
          isCompleted: input.taskCompleted,
          completedAt: input.taskCompleted ? new Date() : null,
        },
      });

      const allTasks = await tx.roadmapTask.findMany({
        where: { stageId },
        select: { isCompleted: true },
      });
      const allDone =
        allTasks.length > 0 && allTasks.every((tk) => tk.isCompleted);

      await tx.roadmapStage.update({
        where: { id: stageId },
        data: { isCompleted: allDone },
      });
    });
  } else {
    await prisma.$transaction(async (tx) => {
      if (input.title !== undefined || input.description !== undefined || input.isCompleted !== undefined) {
        await tx.roadmapStage.update({
          where: { id: stageId },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.isCompleted !== undefined ? { isCompleted: input.isCompleted } : {}),
          },
        });
      }
      // If user explicitly toggles the whole stage completion, sync child tasks
      if (input.isCompleted !== undefined && stage.tasks.length > 0) {
        await tx.roadmapTask.updateMany({
          where: { stageId },
          data: {
            isCompleted: input.isCompleted,
            completedAt: input.isCompleted ? new Date() : null,
          },
        });
      }
    });
  }

  // Touch parent roadmap updatedAt
  const fresh = await prisma.skillRoadmap.update({
    where: { id: roadmapId },
    data: { updatedAt: new Date() },
    include: roadmapInclude,
  });

  return withProgress(fresh);
}

/**
 * Convert a RoadmapTask into a regular Progress Copilot Task.
 * Preserves title and description, and links convertedTaskId atomically
 * to prevent duplicate conversions.
 */
export async function convertTaskToRegularTask(
  userId: string,
  roadmapId: string,
  taskId: string,
) {
  const roadmapTask = await prisma.roadmapTask.findFirst({
    where: {
      id: taskId,
      stage: { roadmapId, roadmap: { userId } },
    },
    include: {
      stage: {
        select: { title: true, roadmap: { select: { title: true } } },
      },
    },
  });

  if (!roadmapTask) throw notFound('Roadmap task not found');

  if (roadmapTask.convertedTaskId) {
    throw conflict('This roadmap task has already been added to your Tasks.');
  }

  const descriptionLines = [
    roadmapTask.description || '',
    '',
    `From Skill Roadmap: ${roadmapTask.stage.roadmap.title} — ${roadmapTask.stage.title}`,
    `Estimated Time: ${roadmapTask.estimatedTime}`,
  ];

  const createdTask = await prisma.$transaction(async (tx) => {
    const newTask = await tx.task.create({
      data: {
        userId,
        title: roadmapTask.title,
        description: descriptionLines.join('\n'),
        priority: 'MEDIUM',
        isCompleted: roadmapTask.isCompleted,
        completedAt: roadmapTask.isCompleted ? new Date() : null,
      },
    });

    await tx.roadmapTask.update({
      where: { id: roadmapTask.id },
      data: { convertedTaskId: newTask.id },
    });

    return newTask;
  });

  const updatedRoadmap = await getRoadmap(userId, roadmapId);
  return {
    task: createdTask,
    roadmap: updatedRoadmap,
  };
}
