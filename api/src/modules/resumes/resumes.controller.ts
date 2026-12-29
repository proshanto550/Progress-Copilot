import type { Request } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import * as service from './resumes.service';
import {
  aiImproveSchema,
  createResumeSchema,
  importGithubSchema,
  importLinkedinPdfSchema,
  importLinkedinSchema,
  updateResumeSchema,
} from './resumes.schema';

function userId(req: Request): string {
  const id = (req as any).user?.id as string | undefined;
  if (!id) {
    const err: any = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return id;
}

/** GET /api/resumes/profile-seed */
export const profileSeed = asyncHandler(async (req, res) => {
  const id = userId(req);
  const content = await service.getProfileSeed(id);
  res.json({ content });
});

/** GET /api/resumes */
export const list = asyncHandler(async (req, res) => {
  const id = userId(req);
  const resumes = await service.listResumes(id);
  res.json({ resumes });
});

/** POST /api/resumes */
export const create = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = createResumeSchema.parse(req.body);
  const resume = await service.createResume(id, data);
  res.status(201).json({ resume });
});

/** GET /api/resumes/:id */
export const getOne = asyncHandler(async (req, res) => {
  const id = userId(req);
  const resume = await service.getResume(id, req.params.id);
  res.json({ resume });
});

/** PATCH /api/resumes/:id */
export const update = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = updateResumeSchema.parse(req.body);
  const resume = await service.updateResume(id, req.params.id, data);
  res.json({ resume });
});

/** DELETE /api/resumes/:id */
export const remove = asyncHandler(async (req, res) => {
  const id = userId(req);
  const out = await service.deleteResume(id, req.params.id);
  res.json(out);
});

/** POST /api/resumes/:id/ai-improve */
export const aiImprove = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = aiImproveSchema.parse(req.body);
  const result = await service.improveResumeWithAi(id, req.params.id, data);
  res.json(result);
});

/** POST /api/resumes/:id/import-linkedin */
export const importLinkedin = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = importLinkedinSchema.parse(req.body);
  const result = await service.importFromLinkedIn(id, req.params.id, data);
  res.json(result);
});

/** POST /api/resumes/:id/import-linkedin-pdf */
export const importLinkedinPdf = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = importLinkedinPdfSchema.parse(req.body);
  const result = await service.importFromLinkedInPdf(id, req.params.id, data);
  res.json(result);
});

/** POST /api/resumes/:id/import-github */
export const importGithub = asyncHandler(async (req, res) => {
  const id = userId(req);
  const data = importGithubSchema.parse(req.body);
  const result = await service.importTopGitHubProjects(id, req.params.id, data);
  res.json(result);
});

/** GET /api/resumes/:id/pdf */
export const downloadPdf = asyncHandler(async (req, res) => {
  const id = userId(req);
  const { buffer, filename } = await service.generateResumePdfBuffer(
    id,
    req.params.id,
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.end(buffer);
});
