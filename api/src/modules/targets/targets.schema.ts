import { z } from 'zod';

/**
 * Zod schemas for the Targets module.
 *
 * A Target is a goal that owns 0..N sub-tasks (Task rows where targetId
 * is set). When every sub-task is completed the target is automatically
 * marked COMPLETED; unchecking any sub-task flips it back to INCOMPLETE.
 */

const priority = z.enum(['HIGH', 'MEDIUM', 'LOW']);
const status = z.enum(['INCOMPLETE', 'COMPLETED']);

const isoDateOptional = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string' || v.length === 0) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  });

const subTaskSeedSchema = z.object({
  title: z.string().trim().min(1, 'Sub-task title is required').max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  deadline: isoDateOptional,
  priority: priority.optional(),
  order: z.coerce.number().int().min(1).max(50).optional(),
  dependsOnOrders: z.array(z.coerce.number().int().min(1).max(50)).max(20).optional(),
});

export const createTargetSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  deadline: isoDateOptional,
  priority: priority.optional(),
  // A target must be created with at least one sub-task. Each sub-task
  // inherits the target's priority when computing points.
  subTasks: z
    .array(subTaskSeedSchema)
    .min(1, 'Add at least one sub-task to create this target')
    .max(50, 'A target can have at most 50 sub-tasks at creation'),
});

export const updateTargetSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    deadline: isoDateOptional,
    priority: priority.optional(),
    status: status.optional(),
  })
  .strict();

export const autoGeneratePreviewSchema = z.object({
  title: z.string().trim().min(1, 'Target title is required').max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  deadline: isoDateOptional,
  priority: priority.optional(),
});

export const confirmAutoTaskItemSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  deadline: isoDateOptional,
  priority: priority.optional(),
  order: z.coerce.number().int().min(1).max(50),
  dependsOnOrders: z.array(z.coerce.number().int().min(1).max(50)).max(20).optional().default([]),
});

export const confirmAutoTasksSchema = z.object({
  tasks: z.array(confirmAutoTaskItemSchema).min(1, 'Select at least one task').max(30),
});

export const aiAutoTaskItemSchema = z.object({
  order: z.coerce.number().int().min(1).max(30),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(800),
  suggestedDeadline: z.string().trim().nullable().optional(),
  suggestedPriority: priority.optional().default('MEDIUM'),
  estimatedDuration: z.string().trim().max(80).optional().nullable(),
  dependsOnOrders: z.array(z.coerce.number().int().min(1).max(30)).max(10).optional().default([]),
});

export const aiAutoTasksOutputSchema = z.object({
  deadlineWarning: z.string().trim().max(500).nullable().optional(),
  tasks: z.array(aiAutoTaskItemSchema).min(1).max(20),
});

export type CreateTargetInput = z.infer<typeof createTargetSchema>;
export type UpdateTargetInput = z.infer<typeof updateTargetSchema>;
export type AutoGeneratePreviewInput = z.infer<typeof autoGeneratePreviewSchema>;
export type ConfirmAutoTaskItem = z.infer<typeof confirmAutoTaskItemSchema>;
