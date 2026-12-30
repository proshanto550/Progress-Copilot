import { useQuery } from '@tanstack/react-query';
import { achievementsApi } from './achievementsApi';
import type { AchievementsResponse } from '../../lib/types';

export const achievementKeys = {
  all: ['achievements'] as const,
  mine: ['achievements', 'my'] as const,
};

export function useAchievements() {
  return useQuery<AchievementsResponse>({
    queryKey: achievementKeys.all,
    queryFn: achievementsApi.listAll,
  });
}

export function useMyAchievements() {
  return useQuery<AchievementsResponse>({
    queryKey: achievementKeys.mine,
    queryFn: achievementsApi.listMine,
  });
}
