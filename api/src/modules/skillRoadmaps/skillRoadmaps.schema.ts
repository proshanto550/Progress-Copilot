import { z } from 'zod';

export const skillLevelSchema = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);

/** Body of POST /api/skill-roadmaps/generate */
export const generateRoadmapSchema = z.object({
  desiredSkill: z
    .string()
    .trim()
    .min(2, 'Please describe the skill or career goal')
    .max(200),
  currentLevel: skillLevelSchema,
  dailyStudyHours: z.coerce
    .number()
    .min(0.5, 'Daily study hours must be at least 0.5')
    .max(16, 'Daily study hours cannot exceed 16'),
  preferredDuration: z
    .string()
    .trim()
    .min(2, 'Please enter a preferred learning duration')
    .max(80),
  additionalInfo: z.string().trim().max(1000).optional().nullable(),
});

/** Body of PATCH /api/skill-roadmaps/:id */
export const updateRoadmapSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(1000).optional(),
    preferredDuration: z.string().trim().min(1).max(80).optional(),
    dailyStudyHours: z.coerce.number().min(0.5).max(16).optional(),
    additionalInfo: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

/** Body of PATCH /api/skill-roadmaps/:id/stages/:stageId */
export const updateStageSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(1000).optional(),
    isCompleted: z.boolean().optional(),
    /** Optional: toggle a specific task inside this stage */
    taskId: z.string().trim().min(1).optional(),
    taskCompleted: z.boolean().optional(),
  })
  .strict();

/* ───────────── Strict Zod validation for Gemini AI JSON output ───────────── */

export const aiRoadmapTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(800),
  estimatedTime: z.string().trim().min(1).max(80),
});

export const aiRoadmapStageSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(1000),
  estimatedTime: z.string().trim().min(1).max(80),
  requiredSkills: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
  tasks: z.array(aiRoadmapTaskSchema).min(2).max(10),
});

export const aiRoadmapOutputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(1000),
  estimatedTotalDuration: z.string().trim().min(1).max(100),
  stages: z.array(aiRoadmapStageSchema).min(3).max(12),
});

export type GenerateRoadmapInput = z.infer<typeof generateRoadmapSchema>;
export type UpdateRoadmapInput = z.infer<typeof updateRoadmapSchema>;
export type UpdateStageInput = z.infer<typeof updateStageSchema>;
export type AiRoadmapOutput = z.infer<typeof aiRoadmapOutputSchema>;
