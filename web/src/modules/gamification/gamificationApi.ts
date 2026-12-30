import { api } from '../../lib/api';
import type { UnlockedBadgeNotice } from '../../lib/types';

export type PomodoroSessionResponse = {
  ok: boolean;
  pointsAwarded: number;
  points: number;
  dailyStreak: number;
  pomodoroCount?: number;
  streakBumped: boolean;
  newlyUnlocked?: UnlockedBadgeNotice[];
};

export const gamificationApi = {
  recordPomodoroSession: async (): Promise<PomodoroSessionResponse> => {
    const { data } = await api.post<PomodoroSessionResponse>('/api/gamification/pomodoro');
    return data;
  },
};
