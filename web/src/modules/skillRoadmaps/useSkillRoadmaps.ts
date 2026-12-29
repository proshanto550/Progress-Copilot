import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { skillRoadmapsApi } from './skillRoadmapsApi';
import type {
  GenerateRoadmapInput,
  SkillRoadmap,
  UpdateRoadmapInput,
  UpdateStageInput,
} from '../../lib/types';

export const skillRoadmapKeys = {
  all: ['skill-roadmaps'] as const,
  detail: (id: string) => ['skill-roadmaps', id] as const,
};

export function useSkillRoadmaps() {
  return useQuery<SkillRoadmap[]>({
    queryKey: skillRoadmapKeys.all,
    queryFn: skillRoadmapsApi.list,
  });
}

export function useGenerateRoadmap() {
  const qc = useQueryClient();
  return useMutation<SkillRoadmap, Error, GenerateRoadmapInput>({
    mutationFn: (input) => skillRoadmapsApi.generate(input),
    onSuccess: (created) => {
      qc.setQueryData<SkillRoadmap[]>(skillRoadmapKeys.all, (prev) => [
        created,
        ...(prev ?? []),
      ]);
    },
  });
}

export function useUpdateRoadmap() {
  const qc = useQueryClient();
  return useMutation<
    SkillRoadmap,
    Error,
    { id: string; input: UpdateRoadmapInput }
  >({
    mutationFn: ({ id, input }) => skillRoadmapsApi.update(id, input),
    onSuccess: (updated) => {
      qc.setQueryData<SkillRoadmap[]>(skillRoadmapKeys.all, (prev) =>
        (prev ?? []).map((r) => (r.id === updated.id ? updated : r)),
      );
    },
  });
}

export function useDeleteRoadmap() {
  const qc = useQueryClient();
  return useMutation<{ ok: true; id: string }, Error, string>({
    mutationFn: (id) => skillRoadmapsApi.remove(id),
    onSuccess: (out) => {
      qc.setQueryData<SkillRoadmap[]>(skillRoadmapKeys.all, (prev) =>
        (prev ?? []).filter((r) => r.id !== out.id),
      );
    },
  });
}

export function useUpdateStage() {
  const qc = useQueryClient();
  return useMutation<
    SkillRoadmap,
    Error,
    { roadmapId: string; stageId: string; input: UpdateStageInput }
  >({
    mutationFn: ({ roadmapId, stageId, input }) =>
      skillRoadmapsApi.updateStage(roadmapId, stageId, input),
    onSuccess: (updated) => {
      qc.setQueryData<SkillRoadmap[]>(skillRoadmapKeys.all, (prev) =>
        (prev ?? []).map((r) => (r.id === updated.id ? updated : r)),
      );
    },
  });
}

export function useConvertRoadmapTask() {
  const qc = useQueryClient();
  return useMutation<
    { roadmap: SkillRoadmap },
    Error,
    { roadmapId: string; taskId: string }
  >({
    mutationFn: ({ roadmapId, taskId }) =>
      skillRoadmapsApi.convertTask(roadmapId, taskId),
    onSuccess: ({ roadmap }) => {
      qc.setQueryData<SkillRoadmap[]>(skillRoadmapKeys.all, (prev) =>
        (prev ?? []).map((r) => (r.id === roadmap.id ? roadmap : r)),
      );
      qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
