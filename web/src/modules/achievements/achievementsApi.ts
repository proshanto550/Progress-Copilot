import { api } from '../../lib/api';
import type { AchievementItem, AchievementsResponse } from '../../lib/types';

export const achievementsApi = {
  listAll: (): Promise<AchievementsResponse> =>
    api
      .get<AchievementsResponse>('/api/achievements')
      .then((r) => r.data),

  listMine: (): Promise<AchievementsResponse> =>
    api
      .get<AchievementsResponse>('/api/achievements/my')
      .then((r) => r.data),

  getOne: (id: string): Promise<AchievementItem> =>
    api
      .get<{ achievement: AchievementItem }>(`/api/achievements/${id}`)
      .then((r) => r.data.achievement),
};
