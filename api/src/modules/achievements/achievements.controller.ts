import type { Request } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import * as service from './achievements.service';

function userId(req: Request): string {
  const id = (req as any).user?.id as string | undefined;
  if (!id) {
    const err: any = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return id;
}

/** GET /api/achievements */
export const listAll = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = await service.listAchievementsForUser(id);
  res.json(data);
});

/** GET /api/achievements/my */
export const listMine = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = await service.listMyUnlockedAchievements(id);
  res.json(data);
});

/** GET /api/achievements/:id */
export const getOne = asyncHandler(async (req, res) => {
  const id = userId(req);
  const achievement = await service.getAchievementDetail(id, req.params.id);
  res.json({ achievement });
});
