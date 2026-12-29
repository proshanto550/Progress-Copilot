import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  useConvertRoadmapTask,
  useDeleteRoadmap,
  useGenerateRoadmap,
  useSkillRoadmaps,
  useUpdateRoadmap,
  useUpdateStage,
} from '../modules/skillRoadmaps/useSkillRoadmaps';
import { getErrorMessage } from '../lib/api';
import type {
  RoadmapStage,
  RoadmapTask,
  SkillLevel,
  SkillRoadmap,
} from '../lib/types';

const LEVEL_OPTIONS: { value: SkillLevel; label: string; hint: string }[] = [
  { value: 'BEGINNER', label: 'Beginner', hint: 'Starting from scratch' },
  {
    value: 'INTERMEDIATE',
    label: 'Intermediate',
    hint: 'Know the basics already',
  },
  { value: 'ADVANCED', label: 'Advanced', hint: 'Looking to master & specialize' },
];

const LEVEL_BADGE: Record<SkillLevel, string> = {
  BEGINNER:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  INTERMEDIATE:
    'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  ADVANCED:
    'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
};

export function SkillRoadmapPage() {
  const roadmapsQ = useSkillRoadmaps();
  const generateMut = useGenerateRoadmap();
  const updateMut = useUpdateRoadmap();
  const deleteMut = useDeleteRoadmap();
  const updateStageMut = useUpdateStage();
  const convertMut = useConvertRoadmapTask();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRoadmap, setEditingRoadmap] = useState<SkillRoadmap | null>(null);
  const [expandedStages, setExpandedStages] = useState<Record<string, boolean>>({});
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const roadmaps = roadmapsQ.data ?? [];

  useEffect(() => {
    if (!roadmaps.length) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !roadmaps.some((r) => r.id === selectedId)) {
      setSelectedId(roadmaps[0].id);
    }
  }, [roadmaps, selectedId]);

  const activeRoadmap = useMemo(
    () => roadmaps.find((r) => r.id === selectedId) ?? null,
    [roadmaps, selectedId],
  );

  // Auto-expand the first incomplete stage whenever a roadmap is selected
  useEffect(() => {
    if (!activeRoadmap) return;
    setExpandedStages((prev) => {
      const next = { ...prev };
      const firstIncomplete = activeRoadmap.stages.find((s) => !s.isCompleted);
      const fallback = activeRoadmap.stages[0];
      const target = firstIncomplete || fallback;
      if (target && next[target.id] === undefined) {
        next[target.id] = true;
      }
      return next;
    });
  }, [activeRoadmap]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(t);
  }, [banner]);

  function toggleStageExpand(stageId: string) {
    setExpandedStages((prev) => ({ ...prev, [stageId]: !prev[stageId] }));
  }

  async function handleToggleTask(stage: RoadmapStage, task: RoadmapTask) {
    if (!activeRoadmap) return;
    try {
      await updateStageMut.mutateAsync({
        roadmapId: activeRoadmap.id,
        stageId: stage.id,
        input: { taskId: task.id, taskCompleted: !task.isCompleted },
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: getErrorMessage(err, 'Failed to update task status.'),
      });
    }
  }

  async function handleToggleStageComplete(stage: RoadmapStage) {
    if (!activeRoadmap) return;
    try {
      await updateStageMut.mutateAsync({
        roadmapId: activeRoadmap.id,
        stageId: stage.id,
        input: { isCompleted: !stage.isCompleted },
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: getErrorMessage(err, 'Failed to update stage status.'),
      });
    }
  }

  async function handleConvertTask(task: RoadmapTask) {
    if (!activeRoadmap || task.convertedTaskId) return;
    try {
      await convertMut.mutateAsync({
        roadmapId: activeRoadmap.id,
        taskId: task.id,
      });
      setBanner({
        type: 'success',
        text: `"${task.title}" added to your Progress Copilot Tasks.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: getErrorMessage(err, 'Could not convert task.'),
      });
    }
  }

  async function handleDelete(roadmap: SkillRoadmap) {
    const ok = window.confirm(
      `Delete roadmap "${roadmap.title}" and all its stages/tasks?`,
    );
    if (!ok) return;
    try {
      await deleteMut.mutateAsync(roadmap.id);
      setBanner({ type: 'success', text: 'Roadmap deleted.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: getErrorMessage(err, 'Failed to delete roadmap.'),
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* ───── Header ───── */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Skill Roadmap
          </h1>
          <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
            Personalized step-by-step learning timelines crafted by Edith AI.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-purple-900/25 hover:from-purple-500 hover:to-fuchsia-500 transition shrink-0"
        >
          <span className="text-base leading-none">+</span> Create New Roadmap
        </button>
      </header>

      {/* ───── Feedback Banner ───── */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={[
              'rounded-xl border px-4 py-3 text-sm font-medium',
              banner.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
            ].join(' ')}
          >
            {banner.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── Loading / Error / Empty ───── */}
      {roadmapsQ.isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 h-72 rounded-2xl border border-purple-200/70 dark:border-white/10 bg-white/60 dark:bg-white/5 animate-pulse" />
          <div className="lg:col-span-8 h-96 rounded-2xl border border-purple-200/70 dark:border-white/10 bg-white/60 dark:bg-white/5 animate-pulse" />
        </div>
      ) : roadmapsQ.isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm text-rose-700 dark:text-rose-200">
            {getErrorMessage(roadmapsQ.error, 'Could not load skill roadmaps.')}
          </p>
          <button
            type="button"
            onClick={() => roadmapsQ.refetch()}
            className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Retry
          </button>
        </div>
      ) : roadmaps.length === 0 ? (
        <div className="rounded-2xl border border-purple-200/80 dark:border-purple-500/20 bg-gradient-to-br from-white/95 via-indigo-50/70 to-purple-50/60 dark:from-[#160e2e]/90 dark:via-[#100824]/85 dark:to-[#0c061a]/95 p-10 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white text-2xl shadow-lg shadow-purple-900/30">
            ✦
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            No skill roadmaps yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-gray-400">
            Tell Edith what you want to learn, your current level, and your daily
            study time — she will build a structured timeline tailored to you.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-purple-900/25 hover:from-purple-500 hover:to-fuchsia-500 transition"
          >
            Create New Roadmap
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* ───── Saved Roadmaps List ───── */}
          <aside className="lg:col-span-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 px-1">
              Your Roadmaps ({roadmaps.length})
            </h2>
            {roadmaps.map((rm) => {
              const isSelected = rm.id === activeRoadmap?.id;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setSelectedId(rm.id)}
                  className={[
                    'w-full text-left rounded-2xl border p-4 transition-all',
                    isSelected
                      ? 'border-purple-500/60 bg-gradient-to-br from-purple-50 via-white to-fuchsia-50 dark:from-[#1f1240] dark:via-[#140b2a] dark:to-[#1a0d30] shadow-md shadow-purple-900/15'
                      : 'border-purple-200/70 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] hover:border-purple-400/50',
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                      {rm.title}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${LEVEL_BADGE[rm.currentLevel]}`}
                    >
                      {rm.currentLevel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-gray-400 line-clamp-2">
                    {rm.desiredSkill}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                    <span>
                      {rm.completedTasks}/{rm.totalTasks} tasks
                    </span>
                    <span className="text-purple-600 dark:text-purple-300">
                      {rm.progressPercent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-purple-100 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-500 transition-all duration-300"
                      style={{ width: `${rm.progressPercent}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </aside>

          {/* ───── Active Roadmap Timeline ───── */}
          {activeRoadmap && (
            <section className="lg:col-span-8 space-y-5">
              {/* Summary Card */}
              <div className="rounded-2xl border border-purple-200/80 dark:border-purple-500/20 bg-gradient-to-br from-white/95 via-indigo-50/70 to-purple-50/50 dark:from-[#160e2e]/90 dark:via-[#100824]/85 dark:to-[#0c061a]/95 p-5 sm:p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${LEVEL_BADGE[activeRoadmap.currentLevel]}`}
                      >
                        {activeRoadmap.currentLevel}
                      </span>
                      <span className="rounded-full border border-purple-300/60 dark:border-white/10 bg-white/70 dark:bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                        {activeRoadmap.totalDuration}
                      </span>
                      <span className="rounded-full border border-purple-300/60 dark:border-white/10 bg-white/70 dark:bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-gray-300">
                        {activeRoadmap.dailyStudyHours} hrs/day
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                      {activeRoadmap.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-gray-300 leading-relaxed">
                      {activeRoadmap.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingRoadmap(activeRoadmap)}
                      className="rounded-lg border border-purple-200 dark:border-white/15 bg-white/80 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-gray-200 hover:bg-purple-50 dark:hover:bg-white/10 transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(activeRoadmap)}
                      disabled={deleteMut.isPending}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Overall Progress */}
                <div className="mt-5">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-700 dark:text-gray-300">
                      Overall Progress ({activeRoadmap.completedTasks} /{' '}
                      {activeRoadmap.totalTasks} tasks completed)
                    </span>
                    <span className="text-purple-600 dark:text-purple-300">
                      {activeRoadmap.progressPercent}%
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-purple-100 dark:bg-white/10">
                    <motion.div
                      initial={false}
                      animate={{ width: `${activeRoadmap.progressPercent}%` }}
                      transition={{ duration: 0.35 }}
                      className="h-full rounded-full bg-gradient-to-r from-purple-600 via-fuchsia-500 to-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Vertical Timeline */}
              <div className="relative pl-6 sm:pl-9 space-y-4 before:absolute before:left-[11px] sm:before:left-[17px] before:top-4 before:bottom-4 before:w-0.5 before:bg-gradient-to-b before:from-purple-500 before:via-fuchsia-500/60 before:to-purple-300/20">
                {activeRoadmap.stages.map((stage) => {
                  const isOpen = !!expandedStages[stage.id];
                  return (
                    <div key={stage.id} className="relative">
                      {/* Timeline Node */}
                      <button
                        type="button"
                        onClick={() => handleToggleStageComplete(stage)}
                        title={
                          stage.isCompleted
                            ? 'Mark stage incomplete'
                            : 'Mark stage complete'
                        }
                        className={[
                          'absolute -left-6 sm:-left-9 top-5 flex h-6 w-6 sm:h-9 sm:w-9 items-center justify-center rounded-full border-2 text-xs font-extrabold transition shadow-sm',
                          stage.isCompleted
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-purple-500 bg-white dark:bg-[#140b2a] text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/40',
                        ].join(' ')}
                      >
                        {stage.isCompleted ? '✓' : stage.order}
                      </button>

                      {/* Stage Card */}
                      <div className="rounded-2xl border border-purple-200/80 dark:border-white/10 bg-white/90 dark:bg-[#120926]/85 backdrop-blur-xl shadow-sm overflow-hidden">
                        <div
                          onClick={() => toggleStageExpand(stage.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleStageExpand(stage.id);
                            }
                          }}
                          className="p-4 sm:p-5 cursor-pointer hover:bg-purple-50/40 dark:hover:bg-white/[0.03] transition"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                                  Stage {stage.order}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-gray-400">
                                  • {stage.estimatedTime}
                                </span>
                                {stage.isCompleted && (
                                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                    Completed
                                  </span>
                                )}
                              </div>
                              <h3 className="mt-0.5 text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                {stage.title}
                              </h3>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs font-bold text-purple-600 dark:text-purple-300">
                                {stage.completedTasks}/{stage.totalTasks} (
                                {stage.progressPercent}%)
                              </span>
                              <span className="text-slate-400 text-sm">
                                {isOpen ? '▲' : '▼'}
                              </span>
                            </div>
                          </div>

                          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-gray-400">
                            {stage.description}
                          </p>

                          {/* Required Skills */}
                          {stage.requiredSkills.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {stage.requiredSkills.map((skill) => (
                                <span
                                  key={skill}
                                  className="rounded-lg border border-purple-200/80 dark:border-purple-500/25 bg-purple-50/80 dark:bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-800 dark:text-purple-200"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Stage Progress Bar */}
                          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-purple-100 dark:bg-white/10">
                            <div
                              className={[
                                'h-full rounded-full transition-all duration-300',
                                stage.isCompleted
                                  ? 'bg-emerald-500'
                                  : 'bg-gradient-to-r from-purple-600 to-fuchsia-500',
                              ].join(' ')}
                              style={{ width: `${stage.progressPercent}%` }}
                            />
                          </div>
                        </div>

                        {/* Stage Tasks */}
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden border-t border-purple-100 dark:border-white/10"
                            >
                              <ul className="divide-y divide-purple-100/80 dark:divide-white/5">
                                {stage.tasks.map((task) => {
                                  const isConverted = Boolean(task.convertedTaskId);
                                  return (
                                    <li
                                      key={task.id}
                                      className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-purple-50/30 dark:hover:bg-white/[0.02]"
                                    >
                                      <div className="flex items-start gap-3 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={task.isCompleted}
                                          onChange={() =>
                                            handleToggleTask(stage, task)
                                          }
                                          className="mt-1 h-4 w-4 shrink-0 rounded border-purple-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                                        />
                                        <div className="min-w-0">
                                          <div
                                            className={[
                                              'text-sm font-semibold',
                                              task.isCompleted
                                                ? 'line-through text-slate-400 dark:text-gray-500'
                                                : 'text-slate-900 dark:text-white',
                                            ].join(' ')}
                                          >
                                            {task.title}
                                          </div>
                                          {task.description && (
                                            <p className="mt-0.5 text-xs text-slate-600 dark:text-gray-400">
                                              {task.description}
                                            </p>
                                          )}
                                          <span className="mt-1 inline-block text-[11px] font-medium text-purple-600 dark:text-purple-400">
                                            Est. {task.estimatedTime}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="shrink-0 pl-7 sm:pl-0">
                                        {isConverted ? (
                                          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            ✓ In Tasks
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleConvertTask(task)}
                                            disabled={convertMut.isPending}
                                            className="rounded-lg border border-purple-300 dark:border-purple-500/30 bg-purple-50/80 dark:bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-700 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-500/20 transition disabled:opacity-50"
                                          >
                                            + Add to Tasks
                                          </button>
                                        )}
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ───── Create Roadmap Modal ───── */}
      <AnimatePresence>
        {showCreateModal && (
          <CreateRoadmapModal
            isSubmitting={generateMut.isPending}
            error={
              generateMut.error
                ? getErrorMessage(generateMut.error, 'Generation failed.')
                : null
            }
            onClose={() => {
              if (!generateMut.isPending) {
                generateMut.reset();
                setShowCreateModal(false);
              }
            }}
            onSubmit={async (payload) => {
              try {
                const created = await generateMut.mutateAsync(payload);
                setSelectedId(created.id);
                setShowCreateModal(false);
                setBanner({
                  type: 'success',
                  text: `Edith generated "${created.title}"!`,
                });
              } catch {
                // error surfaced inside modal
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* ───── Edit Roadmap Modal ───── */}
      <AnimatePresence>
        {editingRoadmap && (
          <EditRoadmapModal
            roadmap={editingRoadmap}
            isSubmitting={updateMut.isPending}
            onClose={() => setEditingRoadmap(null)}
            onSubmit={async (input) => {
              try {
                await updateMut.mutateAsync({
                  id: editingRoadmap.id,
                  input,
                });
                setEditingRoadmap(null);
                setBanner({ type: 'success', text: 'Roadmap updated.' });
              } catch (err) {
                setBanner({
                  type: 'error',
                  text: getErrorMessage(err, 'Failed to update roadmap.'),
                });
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ────────────────────── Modals ────────────────────── */

function CreateRoadmapModal({
  isSubmitting,
  error,
  onClose,
  onSubmit,
}: {
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    desiredSkill: string;
    currentLevel: SkillLevel;
    dailyStudyHours: number;
    preferredDuration: string;
    additionalInfo?: string | null;
  }) => void;
}) {
  const [desiredSkill, setDesiredSkill] = useState('');
  const [currentLevel, setCurrentLevel] = useState<SkillLevel>('BEGINNER');
  const [dailyStudyHours, setDailyStudyHours] = useState('2');
  const [preferredDuration, setPreferredDuration] = useState('12 weeks');
  const [additionalInfo, setAdditionalInfo] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!desiredSkill.trim() || !preferredDuration.trim()) return;
    onSubmit({
      desiredSkill: desiredSkill.trim(),
      currentLevel,
      dailyStudyHours: Number(dailyStudyHours) || 2,
      preferredDuration: preferredDuration.trim(),
      additionalInfo: additionalInfo.trim() || null,
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-purple-300/60 dark:border-purple-500/30 bg-white dark:bg-[#140b2a] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Create New Roadmap
            </h2>
            <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5">
              Edith will craft a realistic, sequential learning timeline for you.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Desired Skill or Career Goal *
            </label>
            <input
              type="text"
              required
              value={desiredSkill}
              onChange={(e) => setDesiredSkill(e.target.value)}
              placeholder='e.g. "I want to become a Full-Stack Web Developer"'
              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Current Skill Level *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {LEVEL_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCurrentLevel(opt.value)}
                  className={[
                    'rounded-xl border px-2 py-2 text-center transition',
                    currentLevel === opt.value
                      ? 'border-purple-500 bg-purple-600/15 text-purple-800 dark:text-purple-200'
                      : 'border-purple-200/80 dark:border-white/10 text-slate-600 dark:text-gray-400 hover:border-purple-400/50',
                  ].join(' ')}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10px] opacity-80">{opt.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                Study Hours Per Day *
              </label>
              <input
                type="number"
                required
                min={0.5}
                max={16}
                step={0.5}
                value={dailyStudyHours}
                onChange={(e) => setDailyStudyHours(e.target.value)}
                className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                Preferred Duration *
              </label>
              <input
                type="text"
                required
                value={preferredDuration}
                onChange={(e) => setPreferredDuration(e.target.value)}
                placeholder="e.g. 12 weeks, 6 months"
                className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Additional Information (Optional)
            </label>
            <textarea
              rows={3}
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              placeholder="List any specific tools, goals, or skills you already know..."
              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500 resize-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-purple-200 dark:border-white/15 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-white/5 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !desiredSkill.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-purple-900/25 hover:from-purple-500 hover:to-fuchsia-500 transition disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Edith is generating...
                </>
              ) : (
                'Generate with Edith'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

function EditRoadmapModal({
  roadmap,
  isSubmitting,
  onClose,
  onSubmit,
}: {
  roadmap: SkillRoadmap;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: { title: string; description: string }) => void;
}) {
  const [title, setTitle] = useState(roadmap.title);
  const [description, setDescription] = useState(roadmap.description);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    onSubmit({ title: title.trim(), description: description.trim() });
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-purple-300/60 dark:border-purple-500/30 bg-white dark:bg-[#140b2a] p-6 shadow-2xl"
      >
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
          Edit Roadmap
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-purple-200 dark:border-white/15 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-gray-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
