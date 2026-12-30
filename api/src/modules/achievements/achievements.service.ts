import { prisma } from '../../lib/prisma';
import { notFound } from '../../lib/errors';
import { calculateProductivityScore } from '../dashboard/dashboard.service';
import { ACHIEVEMENT_CATALOG } from './achievements.catalog';

let seededOnce = false;

/**
 * Idempotently upsert all badge definitions from ACHIEVEMENT_CATALOG.
 * Safe to call multiple times or concurrently.
 */
export async function ensureAchievementsSeeded(): Promise<void> {
  if (seededOnce) return;
  try {
    await prisma.$transaction(
      ACHIEVEMENT_CATALOG.map((item) =>
        prisma.achievement.upsert({
          where: { code: item.code },
          create: item,
          update: {
            title: item.title,
            description: item.description,
            requirement: item.requirement,
            category: item.category,
            icon: item.icon,
            metric: item.metric,
            threshold: item.threshold,
            order: item.order,
          },
        }),
      ),
    );
    seededOnce = true;
  } catch (err) {
    console.warn('[Achievements] Seed skipped/retrying later:', (err as any)?.message || err);
  }
}

export type UserMetricSnapshot = {
  tasks_completed: number;
  targets_completed: number;
  daily_streak: number;
  productivity_score: number;
  pomodoro_count: number;
  courses_completed: number;
};

export type UnlockedBadgeNotice = {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  unlockedAt: Date;
};

async function computeUserMetrics(userId: string): Promise<UserMetricSnapshot> {
  const [user, tasks, targetsCompleted, coursesCompleted] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { dailyStreak: true, pomodoroCount: true },
    }),
    prisma.task.findMany({
      where: { userId },
      select: { isCompleted: true, priority: true },
    }),
    prisma.target.count({
      where: { userId, status: 'COMPLETED' },
    }),
    prisma.course.count({
      where: { userId, isCompleted: true },
    }),
  ]);

  const dailyStreak = user?.dailyStreak ?? 0;
  const pomodoroCount = user?.pomodoroCount ?? 0;
  const tasksCompleted = tasks.filter((t) => t.isCompleted).length;
  const { productivityScore } = calculateProductivityScore(tasks, dailyStreak);

  return {
    tasks_completed: tasksCompleted,
    targets_completed: targetsCompleted,
    daily_streak: dailyStreak,
    productivity_score: productivityScore,
    pomodoro_count: pomodoroCount,
    courses_completed: coursesCompleted,
  };
}

function getMetricValue(metrics: UserMetricSnapshot, metric: string): number {
  switch (metric) {
    case 'tasks_completed':
      return metrics.tasks_completed;
    case 'targets_completed':
      return metrics.targets_completed;
    case 'daily_streak':
      return metrics.daily_streak;
    case 'productivity_score':
      return metrics.productivity_score;
    case 'pomodoro_count':
      return metrics.pomodoro_count;
    case 'courses_completed':
      return metrics.courses_completed;
    default:
      return 0;
  }
}

/**
 * Evaluate all achievements for the given user strictly from server-side DB state.
 * Duplicate-safe via @@unique([userId, achievementId]) + skipDuplicates inside a transaction.
 * Creates persistent Notification rows for newly unlocked badges.
 */
export async function evaluateAchievementsForUser(
  userId: string,
): Promise<UnlockedBadgeNotice[]> {
  await ensureAchievementsSeeded();

  const [allAchievements, existingUnlocks, metrics] = await Promise.all([
    prisma.achievement.findMany({ orderBy: [{ order: 'asc' }] }),
    prisma.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true },
    }),
    computeUserMetrics(userId),
  ]);

  const unlockedSet = new Set(existingUnlocks.map((u) => u.achievementId));

  const qualifying = allAchievements.filter((a) => {
    if (unlockedSet.has(a.id)) return false;
    return getMetricValue(metrics, a.metric) >= a.threshold;
  });

  if (qualifying.length === 0) return [];

  const unlockedAt = new Date();
  const newlyUnlocked: UnlockedBadgeNotice[] = [];

  await prisma.$transaction(async (tx) => {
    for (const badge of qualifying) {
      // Atomic duplicate-safe insert
      const inserted = await tx.userAchievement.createMany({
        data: [{ userId, achievementId: badge.id, unlockedAt }],
        skipDuplicates: true,
      });
      if (inserted.count > 0) {
        newlyUnlocked.push({
          id: badge.id,
          code: badge.code,
          title: badge.title,
          description: badge.description,
          icon: badge.icon,
          category: badge.category,
          unlockedAt,
        });
        await tx.notification.create({
          data: {
            userId,
            type: 'ACHIEVEMENT',
            title: `${badge.icon} Badge Unlocked: ${badge.title}`,
            message: `${badge.description} (${badge.requirement})`,
          },
        });
      }
    }
  });

  return newlyUnlocked;
}

export async function listAchievementsForUser(userId: string) {
  await evaluateAchievementsForUser(userId);

  const [achievements, unlocks, metrics] = await Promise.all([
    prisma.achievement.findMany({ orderBy: [{ order: 'asc' }] }),
    prisma.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true, unlockedAt: true },
    }),
    computeUserMetrics(userId),
  ]);

  const unlockMap = new Map(unlocks.map((u) => [u.achievementId, u.unlockedAt]));

  const items = achievements.map((a) => {
    const unlockedAt = unlockMap.get(a.id) ?? null;
    const currentValue = getMetricValue(metrics, a.metric);
    const progressPercent = Math.min(
      100,
      a.threshold > 0 ? Math.round((currentValue / a.threshold) * 100) : 0,
    );
    return {
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      requirement: a.requirement,
      category: a.category,
      icon: a.icon,
      metric: a.metric,
      threshold: a.threshold,
      currentValue,
      progressPercent,
      unlocked: Boolean(unlockedAt),
      unlockedAt,
    };
  });

  const total = items.length;
  const unlockedCount = items.filter((i) => i.unlocked).length;
  const lockedCount = total - unlockedCount;
  const completionPercent = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

  return {
    summary: {
      total,
      unlocked: unlockedCount,
      locked: lockedCount,
      completionPercent,
    },
    achievements: items,
  };
}

export async function listMyUnlockedAchievements(userId: string) {
  const full = await listAchievementsForUser(userId);
  return {
    summary: full.summary,
    achievements: full.achievements.filter((a) => a.unlocked),
  };
}

export async function getAchievementDetail(userId: string, idOrCode: string) {
  await evaluateAchievementsForUser(userId);

  const badge = await prisma.achievement.findFirst({
    where: {
      OR: [{ id: idOrCode }, { code: idOrCode.toUpperCase() }],
    },
  });
  if (!badge) throw notFound('Achievement not found');

  const [unlock, metrics] = await Promise.all([
    prisma.userAchievement.findUnique({
      where: {
        userId_achievementId: {
          userId,
          achievementId: badge.id,
        },
      },
      select: { unlockedAt: true },
    }),
    computeUserMetrics(userId),
  ]);

  const currentValue = getMetricValue(metrics, badge.metric);
  const progressPercent = Math.min(
    100,
    badge.threshold > 0 ? Math.round((currentValue / badge.threshold) * 100) : 0,
  );

  return {
    id: badge.id,
    code: badge.code,
    title: badge.title,
    description: badge.description,
    requirement: badge.requirement,
    category: badge.category,
    icon: badge.icon,
    metric: badge.metric,
    threshold: badge.threshold,
    currentValue,
    progressPercent,
    unlocked: Boolean(unlock),
    unlockedAt: unlock?.unlockedAt ?? null,
  };
}
