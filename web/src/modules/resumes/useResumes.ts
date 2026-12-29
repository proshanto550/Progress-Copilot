import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resumesApi } from './resumesApi';
import type {
  Resume,
  ResumeAiAction,
  ResumeAiResult,
  ResumeContent,
  ResumeTemplate,
} from '../../lib/types';

export const resumeKeys = {
  all: ['resumes'] as const,
};

export function useResumes() {
  return useQuery<Resume[]>({
    queryKey: resumeKeys.all,
    queryFn: resumesApi.list,
  });
}

export function useCreateResume() {
  const qc = useQueryClient();
  return useMutation<
    Resume,
    Error,
    { title: string; template?: ResumeTemplate; seedFromProfile?: boolean }
  >({
    mutationFn: (input) => resumesApi.create(input),
    onSuccess: (created) => {
      qc.setQueryData<Resume[]>(resumeKeys.all, (prev) => [
        created,
        ...(prev ?? []),
      ]);
    },
  });
}

export function useUpdateResume() {
  const qc = useQueryClient();
  return useMutation<
    Resume,
    Error,
    {
      id: string;
      input: {
        title?: string;
        template?: ResumeTemplate;
        content?: ResumeContent;
      };
    }
  >({
    mutationFn: ({ id, input }) => resumesApi.update(id, input),
    onSuccess: (updated) => {
      qc.setQueryData<Resume[]>(resumeKeys.all, (prev) =>
        (prev ?? []).map((r) => (r.id === updated.id ? updated : r)),
      );
    },
  });
}

export function useDeleteResume() {
  const qc = useQueryClient();
  return useMutation<{ ok: true; id: string }, Error, string>({
    mutationFn: (id) => resumesApi.remove(id),
    onSuccess: (out) => {
      qc.setQueryData<Resume[]>(resumeKeys.all, (prev) =>
        (prev ?? []).filter((r) => r.id !== out.id),
      );
    },
  });
}

export function useResumeAiImprove() {
  return useMutation<
    ResumeAiResult,
    Error,
    { id: string; action: ResumeAiAction; text?: string; context?: string }
  >({
    mutationFn: ({ id, ...input }) => resumesApi.aiImprove(id, input),
  });
}
