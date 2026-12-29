import { api } from '../../lib/api';
import type {
  GenerateRoadmapInput,
  SkillRoadmap,
  Task,
  UpdateRoadmapInput,
  UpdateStageInput,
} from '../../lib/types';

export const skillRoadmapsApi = {
  list: (): Promise<SkillRoadmap[]> =>
    api
      .get<{ roadmaps: SkillRoadmap[] }>('/api/skill-roadmaps')
      .then((r) => r.data.roadmaps),

  getOne: (id: string): Promise<SkillRoadmap> =>
    api
      .get<{ roadmap: SkillRoadmap }>(`/api/skill-roadmaps/${id}`)
      .then((r) => r.data.roadmap),

  generate: (input: GenerateRoadmapInput): Promise<SkillRoadmap> =>
    api
      .post<{ roadmap: SkillRoadmap }>('/api/skill-roadmaps/generate', input)
      .then((r) => r.data.roadmap),

  update: (id: string, input: UpdateRoadmapInput): Promise<SkillRoadmap> =>
    api
      .patch<{ roadmap: SkillRoadmap }>(`/api/skill-roadmaps/${id}`, input)
      .then((r) => r.data.roadmap),

  remove: (id: string): Promise<{ ok: true; id: string }> =>
    api
      .delete<{ ok: true; id: string }>(`/api/skill-roadmaps/${id}`)
      .then((r) => r.data),

  updateStage: (
    roadmapId: string,
    stageId: string,
    input: UpdateStageInput,
  ): Promise<SkillRoadmap> =>
    api
      .patch<{ roadmap: SkillRoadmap }>(
        `/api/skill-roadmaps/${roadmapId}/stages/${stageId}`,
        input,
      )
      .then((r) => r.data.roadmap),

  convertTask: (
    roadmapId: string,
    taskId: string,
  ): Promise<{ task: Task; roadmap: SkillRoadmap }> =>
    api
      .post<{ task: Task; roadmap: SkillRoadmap }>(
        `/api/skill-roadmaps/${roadmapId}/tasks/${taskId}/convert`,
      )
      .then((r) => r.data),
};
