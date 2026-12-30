import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useAchievements } from '../modules/achievements/useAchievements';
import { getErrorMessage } from '../lib/api';
import type { AchievementCategory } from '../lib/types';

const CATEGORIES: { value: 'ALL' | AchievementCategory; label: string }[] = [
  { value: 'ALL', label: 'All Badges' },
  { value: 'TASK', label: 'Tasks' },
  { value: 'TARGET', label: 'Targets' },
  { value: 'CONSISTENCY', label: 'Consistency' },
  { value: 'PRODUCTIVITY', label: 'Productivity' },
  { value: 'LEARNING', label: 'Learning' },
];

const CATEGORY_COLORS: Record<AchievementCategory, string> = {
  TASK: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  TARGET: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
  CONSISTENCY: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  PRODUCTIVITY: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  LEARNING: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
};

function formatUnlockDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function AchievementsPage() {
  const { data, isLoading, isError, error, refetch } = useAchievements();
  const [category, setCategory] = useState<'ALL' | AchievementCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');

  const filtered = useMemo(() => {
    const list = data?.achievements ?? [];
    return list.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (statusFilter === 'UNLOCKED' && !item.unlocked) return false;
      if (statusFilter === 'LOCKED' && item.unlocked) return false;
      return true;
    });
  }, [data, category, statusFilter]);

  const summary = data?.summary ?? {
    total: 0,
    unlocked: 0,
    locked: 0,
    completionPercent: 0,
  };

  return (
    <div className="space-y-6">
      {/* ───── Header ───── */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Achievements & Badges
          </h1>
          <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
            Automatically unlocked as you complete tasks, targets, streaks, focus sessions, and courses.
          </p>
        </div>
      </header>

      {/* ───── Summary Cards ───── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <SummaryCard
          label="Total Badges"
          value={summary.total}
          accent="from-purple-600 to-indigo-600"
        />
        <SummaryCard
          label="Unlocked"
          value={summary.unlocked}
          accent="from-emerald-500 to-teal-500"
        />
        <SummaryCard
          label="Locked"
          value={summary.locked}
          accent="from-slate-500 to-slate-600"
        />
        <SummaryCard
          label="Completion"
          value={`${summary.completionPercent}%`}
          accent="from-fuchsia-600 to-purple-600"
        />
      </div>

      {/* Overall Progress Bar */}
      <div className="rounded-2xl border border-purple-200/80 dark:border-purple-500/20 bg-white/90 dark:bg-[#140b2a]/85 p-4 shadow-sm">
        <div className="flex items-center justify-between text-xs font-bold mb-2">
          <span className="text-slate-700 dark:text-gray-300">
            Achievement Progress ({summary.unlocked} of {summary.total} badges unlocked)
          </span>
          <span className="text-purple-600 dark:text-purple-300">
            {summary.completionPercent}%
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-purple-100 dark:bg-white/10">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${summary.completionPercent}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="h-full rounded-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-emerald-500"
          />
        </div>
      </div>

      {/* ───── Filters ───── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategory(c.value)}
              className={[
                'rounded-xl border px-3 py-1.5 text-xs font-bold transition',
                category === c.value
                  ? 'border-purple-500 bg-purple-600 text-white shadow-sm'
                  : 'border-purple-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] text-slate-700 dark:text-gray-300 hover:border-purple-400/50',
              ].join(' ')}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5 shrink-0">
          {(['ALL', 'UNLOCKED', 'LOCKED'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={[
                'rounded-lg border px-2.5 py-1 text-[11px] font-bold transition',
                statusFilter === s
                  ? 'border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                  : 'border-purple-200/70 dark:border-white/10 text-slate-600 dark:text-gray-400',
              ].join(' ')}
            >
              {s === 'ALL' ? 'All' : s === 'UNLOCKED' ? 'Unlocked' : 'Locked'}
            </button>
          ))}
        </div>
      </div>

      {/* ───── Loading / Error / Grid ───── */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-48 rounded-2xl border border-purple-200/60 dark:border-white/10 bg-white/60 dark:bg-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm text-rose-700 dark:text-rose-200">
            {getErrorMessage(error, 'Failed to load achievements.')}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-purple-200/70 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] p-10 text-center">
          <p className="text-sm font-semibold text-slate-600 dark:text-gray-400">
            No badges match this filter yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((badge, idx) => (
            <motion.div
              key={badge.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.25, delay: Math.min(idx * 0.03, 0.3) }}
              className={[
                'relative rounded-2xl border p-5 flex flex-col justify-between transition-all shadow-sm',
                badge.unlocked
                  ? 'border-purple-400/60 bg-gradient-to-br from-white via-purple-50/70 to-fuchsia-50/60 dark:from-[#1f1340] dark:via-[#150b2e] dark:to-[#1a0d30] shadow-purple-900/15'
                  : 'border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] opacity-80',
              ].join(' ')}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={[
                      'h-12 w-12 rounded-2xl flex items-center justify-center text-2xl shadow-sm border',
                      badge.unlocked
                        ? 'bg-gradient-to-br from-purple-600/20 to-fuchsia-500/20 border-purple-400/40'
                        : 'bg-slate-200/70 dark:bg-white/5 border-slate-300/60 dark:border-white/10 grayscale',
                    ].join(' ')}
                  >
                    {badge.icon}
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${CATEGORY_COLORS[badge.category]}`}
                  >
                    {badge.category}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                  {badge.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                  {badge.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-purple-100 dark:border-white/10 space-y-2">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                  {badge.requirement}
                </div>

                {badge.unlocked ? (
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ✓ Unlocked
                    </span>
                    <span className="text-slate-500 dark:text-gray-400">
                      {formatUnlockDate(badge.unlockedAt)}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-gray-400">
                      <span>
                        {Math.min(badge.currentValue, badge.threshold)} / {badge.threshold}
                      </span>
                      <span>{badge.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-500"
                        style={{ width: `${badge.progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-purple-200/80 dark:border-white/10 bg-white/90 dark:bg-[#140b2a]/85 p-4 shadow-sm">
      <div className="text-xs font-bold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
        {label}
      </div>
      <div
        className={`mt-1 text-2xl sm:text-3xl font-extrabold bg-gradient-to-r ${accent} bg-clip-text text-transparent`}
      >
        {value}
      </div>
    </div>
  );
}
