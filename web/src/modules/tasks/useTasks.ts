import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tasksApi } from './tasksApi';
import { getErrorMessage } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import type {
  CreateTaskInput,
  Task,
  ToggleTaskResult,
  UpdateTaskInput,
} from '../../lib/types';

/**
 * useTasks — list/create/update/toggle/delete tasks for the current user.
 *
 * `toggle()` returns the rich server response (pointsDelta + streakBumped)
 * so callers can show a toast or refresh the auth context to reflect the
 * updated `points` / `dailyStreak`.
 */
export function useTasks(filter?: { targetId?: string }) {
  const qc = useQueryClient();
  const { addToast } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  // `loading` only flips true on the initial fetch. Silent reloads keep the
  // UI mounted so a toggle doesn't flash the skeleton and lose state.
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const list = filter?.targetId
        ? await tasksApi.listByTarget(filter.targetId)
        : await tasksApi.list();
      setTasks(list);
    } catch (e) {
      setError(getErrorMessage(e, 'Failed to load tasks'));
    } finally {
      setLoading(false);
    }
  }, [filter?.targetId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const create = useCallback(async (data: CreateTaskInput) => {
    const t = await tasksApi.create(data);
    setTasks((prev) => [t, ...prev]);
    void reload();
    return t;
  }, [reload]);

  const update = useCallback(async (id: string, data: UpdateTaskInput) => {
    const t = await tasksApi.update(id, data);
    setTasks((prev) => prev.map((x) => (x.id === id ? { ...x, ...t } : x)));
    void reload();
    return t;
  }, [reload]);

  const toggle = useCallback(
    async (id: string, isCompleted: boolean): Promise<ToggleTaskResult> => {
      const result = await tasksApi.toggle(id, isCompleted);
      setTasks((prev) =>
        prev.map((x) =>
          x.id === id
            ? { ...x, isCompleted: result.task.isCompleted, completedAt: result.task.completedAt }
            : x,
        ),
      );
      void reload();
      if (result.newlyUnlocked && result.newlyUnlocked.length > 0) {
        qc.invalidateQueries({ queryKey: ['achievements'] });
        for (const badge of result.newlyUnlocked) {
          addToast({
            title: `${badge.icon} Badge Unlocked: ${badge.title}!`,
            message: badge.description,
            type: 'success',
            duration: 6000,
          });
        }
      }
      return result;
    },
    [addToast, qc, reload],
  );

  const remove = useCallback(async (id: string) => {
    await tasksApi.remove(id);
    setTasks((prev) => prev.filter((x) => x.id !== id));
    void reload();
  }, [reload]);

  return { tasks, loading, error, reload, create, update, toggle, remove };
}