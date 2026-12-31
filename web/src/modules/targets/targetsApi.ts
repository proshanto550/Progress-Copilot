import { api } from '../../lib/api';
import type {
  AutoGenerateTasksResponse,
  CreateTargetInput,
  Priority,
  Target,
  UpdateTargetInput,
} from '../../lib/types';

/** Thin Axios wrapper around the `/api/targets` endpoints. */

export const targetsApi = {
  list: () =>
    api.get<{ targets: Target[] }>('/api/targets').then((r) => r.data.targets),

  get: (id: string) =>
    api.get<{ target: Target }>(`/api/targets/${id}`).then((r) => r.data.target),

  create: (data: CreateTargetInput) =>
    api.post<{ target: Target }>('/api/targets', data).then((r) => r.data.target),

  update: (id: string, data: UpdateTargetInput) =>
    api
      .patch<{ target: Target }>(`/api/targets/${id}`, data)
      .then((r) => r.data.target),

  remove: (id: string) =>
    api.delete<{ ok: true }>(`/api/targets/${id}`).then((r) => r.data),

  autoGeneratePreview: (data: {
    title: string;
    description?: string | null;
    deadline?: string | null;
    priority?: Priority;
  }) =>
    api
      .post<AutoGenerateTasksResponse>('/api/targets/auto-generate-tasks', data)
      .then((r) => r.data),

  autoGenerateForTarget: (targetId: string) =>
    api
      .post<AutoGenerateTasksResponse>(`/api/targets/${targetId}/auto-generate-tasks`, {})
      .then((r) => r.data),

  confirmAutoTasks: (
    targetId: string,
    tasks: Array<{
      title: string;
      description?: string | null;
      deadline?: string | null;
      priority?: Priority;
      order: number;
      dependsOnOrders: number[];
    }>,
  ) =>
    api
      .post<{ addedCount: number; target: Target }>(
        `/api/targets/${targetId}/auto-confirm-tasks`,
        { tasks },
      )
      .then((r) => r.data),
};

export type { CreateTargetInput, UpdateTargetInput };