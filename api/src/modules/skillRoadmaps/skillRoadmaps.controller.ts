import type { Request } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import * as service from './skillRoadmaps.service';
import {
  generateRoadmapSchema,
  updateRoadmapSchema,
  updateStageSchema,
} from './skillRoadmaps.schema';

function userId(req: Request): string {
  const id = (req as any).user?.id as string | undefined;
  if (!id) {
    const err: any = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return id;
}

/** POST /api/skill-roadmaps/generate */
export const generate = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = generateRoadmapSchema.parse(req.body);
  const roadmap = await service.generateRoadmap(id, data);
  res.status(201).json({ roadmap });
});

/** GET /api/skill-roadmaps */
export const list = asyncHandler(async (req, res) => {
  const id = userId(req);
  const roadmaps = await service.listRoadmaps(id);
  res.json({ roadmaps });
});

/** GET /api/skill-roadmaps/:id */
export const getOne = asyncHandler(async (req, res) => {
  const id = userId(req);
  const roadmap = await service.getRoadmap(id, req.params.id);
  res.json({ roadmap });
});

/** PATCH /api/skill-roadmaps/:id */
export const update = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = updateRoadmapSchema.parse(req.body);
  const roadmap = await service.updateRoadmap(id, req.params.id, data);
  res.json({ roadmap });
});

/** DELETE /api/skill-roadmaps/:id */
export const remove = asyncHandler(async (req, res) => {
  const id = userId(req);
  const out = await service.deleteRoadmap(id, req.params.id);
  res.json(out);
});

/** PATCH /api/skill-roadmaps/:id/stages/:stageId */
export const updateStage = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = updateStageSchema.parse(req.body);
  const roadmap = await service.updateStage(
    id,
    req.params.id,
    req.params.stageId,
    data,
  );
  res.json({ roadmap });
});

/** POST /api/skill-roadmaps/:id/tasks/:taskId/convert */
export const convertTask = asyncHandler(async (req, res) => {
  const id = userId(req);
  const result = await service.convertTaskToRegularTask(
    id,
    req.params.id,
    req.params.taskId,
  );
  res.status(201).json(result);
});
