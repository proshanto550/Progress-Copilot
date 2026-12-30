export type AchievementCategoryKey =
  | 'TASK'
  | 'TARGET'
  | 'CONSISTENCY'
  | 'PRODUCTIVITY'
  | 'LEARNING';

export type AchievementMetricKey =
  | 'tasks_completed'
  | 'targets_completed'
  | 'daily_streak'
  | 'productivity_score'
  | 'pomodoro_count'
  | 'courses_completed';

export type AchievementSeedItem = {
  code: string;
  title: string;
  description: string;
  requirement: string;
  category: AchievementCategoryKey;
  icon: string;
  metric: AchievementMetricKey;
  threshold: number;
  order: number;
};

/**
 * Configurable badge catalog. Add new entries here to introduce
 * additional achievements automatically on next server startup / check.
 */
export const ACHIEVEMENT_CATALOG: AchievementSeedItem[] = [
  // Task Achievements
  {
    code: 'FIRST_TASK',
    title: 'First Task',
    description: 'Every great streak begins with a single finished task.',
    requirement: 'Complete your first task',
    category: 'TASK',
    icon: '✅',
    metric: 'tasks_completed',
    threshold: 1,
    order: 1,
  },
  {
    code: 'TASK_STARTER',
    title: 'Task Starter',
    description: 'Momentum is building — keep knocking out those tasks.',
    requirement: 'Complete 10 tasks',
    category: 'TASK',
    icon: '🚀',
    metric: 'tasks_completed',
    threshold: 10,
    order: 2,
  },
  {
    code: 'TASK_MASTER',
    title: 'Task Master',
    description: 'Half a hundred tasks completed with focus and discipline.',
    requirement: 'Complete 50 tasks',
    category: 'TASK',
    icon: '⚡',
    metric: 'tasks_completed',
    threshold: 50,
    order: 3,
  },
  {
    code: 'TASK_CHAMPION',
    title: 'Task Champion',
    description: 'A century of completed tasks. Truly unstoppable execution.',
    requirement: 'Complete 100 tasks',
    category: 'TASK',
    icon: '🏆',
    metric: 'tasks_completed',
    threshold: 100,
    order: 4,
  },

  // Target Achievements
  {
    code: 'FIRST_TARGET',
    title: 'First Target',
    description: 'You turned a long-term goal into a completed milestone.',
    requirement: 'Complete your first target',
    category: 'TARGET',
    icon: '🎯',
    metric: 'targets_completed',
    threshold: 1,
    order: 10,
  },
  {
    code: 'GOAL_GETTER',
    title: 'Goal Getter',
    description: 'Consistently setting meaningful targets and crossing the finish line.',
    requirement: 'Complete 5 targets',
    category: 'TARGET',
    icon: '🌟',
    metric: 'targets_completed',
    threshold: 5,
    order: 11,
  },
  {
    code: 'GOAL_MASTER',
    title: 'Goal Master',
    description: 'Ten full targets conquered — mastery of long-term planning.',
    requirement: 'Complete 10 targets',
    category: 'TARGET',
    icon: '👑',
    metric: 'targets_completed',
    threshold: 10,
    order: 12,
  },

  // Consistency Achievements
  {
    code: 'STREAK_3',
    title: '3-Day Streak',
    description: 'Three consecutive days of real progress.',
    requirement: 'Reach a 3-day daily streak',
    category: 'CONSISTENCY',
    icon: '🔥',
    metric: 'daily_streak',
    threshold: 3,
    order: 20,
  },
  {
    code: 'STREAK_7',
    title: '7-Day Streak',
    description: 'A full week of daily momentum without missing a beat.',
    requirement: 'Reach a 7-day daily streak',
    category: 'CONSISTENCY',
    icon: '💪',
    metric: 'daily_streak',
    threshold: 7,
    order: 21,
  },
  {
    code: 'STREAK_30',
    title: '30-Day Streak',
    description: 'A whole month of unwavering consistency.',
    requirement: 'Reach a 30-day daily streak',
    category: 'CONSISTENCY',
    icon: '🌙',
    metric: 'daily_streak',
    threshold: 30,
    order: 22,
  },
  {
    code: 'STREAK_100',
    title: '100-Day Streak',
    description: 'Legendary discipline — one hundred days straight.',
    requirement: 'Reach a 100-day daily streak',
    category: 'CONSISTENCY',
    icon: '💎',
    metric: 'daily_streak',
    threshold: 100,
    order: 23,
  },

  // Productivity Achievements
  {
    code: 'HIGH_PERFORMER',
    title: 'High Performer',
    description: 'Operating at peak efficiency with strong consistency and priority focus.',
    requirement: 'Achieve a productivity score of 90 or above',
    category: 'PRODUCTIVITY',
    icon: '📈',
    metric: 'productivity_score',
    threshold: 90,
    order: 30,
  },
  {
    code: 'PERFECT_DAY',
    title: 'Perfect Day',
    description: 'Flawless execution — a 100/100 productivity score.',
    requirement: 'Achieve a productivity score of 100',
    category: 'PRODUCTIVITY',
    icon: '✨',
    metric: 'productivity_score',
    threshold: 100,
    order: 31,
  },
  {
    code: 'FOCUS_MASTER',
    title: 'Focus Master',
    description: 'Deep work champion with twenty-five completed Pomodoro sessions.',
    requirement: 'Complete 25 Pomodoro sessions',
    category: 'PRODUCTIVITY',
    icon: '⏱️',
    metric: 'pomodoro_count',
    threshold: 25,
    order: 32,
  },

  // Learning Achievements
  {
    code: 'FIRST_COURSE',
    title: 'First Course',
    description: 'Committed to lifelong learning by finishing your first course.',
    requirement: 'Complete your first course',
    category: 'LEARNING',
    icon: '📚',
    metric: 'courses_completed',
    threshold: 1,
    order: 40,
  },
  {
    code: 'KNOWLEDGE_SEEKER',
    title: 'Knowledge Seeker',
    description: 'Five courses completed — building serious expertise.',
    requirement: 'Complete 5 courses',
    category: 'LEARNING',
    icon: '🎓',
    metric: 'courses_completed',
    threshold: 5,
    order: 41,
  },
];
