export type User = {
  id: string;
  fullName: string;
  email: string;
  avatar: string | null;
  theme: 'light' | 'dark';
  points: number;
  dailyStreak: number;
  createdAt: string;
};

export type AuthResponse = { token: string; user: User };

/* ─────────────────────────────────────────────────────────────────── */
/* Phase 4 — Targets / Tasks / Future Goal                              */
/* ─────────────────────────────────────────────────────────────────── */

export type Priority = 'HIGH' | 'MEDIUM' | 'LOW';
export type TargetStatus = 'INCOMPLETE' | 'COMPLETED';

export type FutureGoal = {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export type Target = {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  deadline: string | null;
  priority: Priority;
  status: TargetStatus;
  createdAt: string;
  updatedAt: string;
  /** Sub-tasks are only populated on the GET /targets/:id endpoint. */
  tasks?: Task[];
};

export type TaskDependencyRef = {
  id: string;
  title: string;
  isCompleted: boolean;
  priority: Priority;
  targetId: string | null;
};

export type Task = {
  id: string;
  userId: string;
  /** Null for a standalone task; set for a target sub-task. */
  targetId: string | null;
  title: string;
  description: string | null;
  deadline: string | null;
  isCompleted: boolean;
  priority: Priority;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Hydrated for sub-tasks so the Tasks page can show a parent badge. */
  target?: {
    id: string;
    title: string;
    deadline: string | null;
    status: TargetStatus;
  } | null;
  prerequisiteTasks?: TaskDependencyRef[];
  prerequisiteTaskIds?: string[];
  dependentTasks?: { id: string; title: string; isCompleted: boolean }[];
  blockedBy?: { id: string; title: string }[];
  isBlocked?: boolean;
  dependencyStatus?: 'COMPLETED' | 'BLOCKED' | 'AVAILABLE';
};

export type UnlockedBadgeNotice = {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  unlockedAt: string;
};

/**
 * Response shape for `PATCH /tasks/:id/toggle`.
 * `pointsDelta` is +5/4/3/2 on completion, or the negative of the same
 * value on uncheck. `streakBumped` is true only on the call that crossed
 * into a new UTC day.
 */
export type ToggleTaskResult = {
  task: Task;
  pointsDelta: number;
  streakBumped: boolean;
  newlyUnlocked?: UnlockedBadgeNotice[];
};

/* ── Input DTOs (mirror the backend Zod schemas so the wire contract is
     shared between the two packages without a build-time dependency). */

export type CreateTaskInput = {
  title: string;
  description?: string | null;
  deadline?: Date | string | null;
  priority?: Priority;
  targetId?: string | null;
  prerequisiteTaskIds?: string[];
};

export type UpdateTaskInput = Partial<CreateTaskInput>;

export type TargetSubTaskSeed = {
  title: string;
  description?: string | null;
  deadline?: Date | string | null;
  priority?: Priority;
  order?: number;
  dependsOnOrders?: number[];
};

export type GeneratedSubTaskPreview = {
  order: number;
  title: string;
  description: string;
  suggestedDeadline: string | null;
  suggestedPriority: Priority;
  estimatedDuration: string | null;
  dependsOnOrders: number[];
};

export type AutoGenerateTasksResponse = {
  deadlineWarning: string | null;
  tasks: GeneratedSubTaskPreview[];
};

export type CreateTargetInput = {
  title: string;
  description?: string | null;
  deadline?: Date | string | null;
  priority?: Priority;
  /** A target must be created with at least one sub-task. */
  subTasks: TargetSubTaskSeed[];
};

export type UpdateTargetInput = {
  title?: string;
  description?: string | null;
  deadline?: Date | string | null;
  priority?: Priority;
  status?: TargetStatus;
};

/* ────────────────────────────────────────────────────────────────────────────
 * Phase 5 — Dashboard / My Progress payloads
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * A target with pre-computed sub-task progress. Returned by the dashboard
 * and progress endpoints so the UI can render bars without N+1 queries.
 */
export type TargetWithProgress = Target & {
  taskTotal: number;
  doneTotal: number;
  percent: number;
};

/** One cell of the 365-day contribution grid (or a 30/90-day slice). */
export type ContributionCell = {
  /** YYYY-MM-DD in UTC. */
  date: string;
  count: number;
};

export type ReminderLite = {
  id: string;
  userId: string;
  targetId: string | null;
  taskId: string | null;
  time: string;
  isSent: boolean;
  createdAt: string;
  updatedAt: string;
  target?: { id: string; title: string } | null;
  task?: { id: string; title: string } | null;
};

export type DashboardProjects = {
  githubConnected: boolean;
  repoCount: number;
};

export type ProductivityBreakdown = {
  completionScore: number;
  priorityScore: number;
  consistencyScore: number;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  highPriorityTotal: number;
  highPriorityCompleted: number;
  highPriorityRate: number;
  dailyStreak: number;
};

/** Payload of GET /api/dashboard. */
export type DashboardData = {
  user: {
    id: string;
    fullName: string;
    avatar: string | null;
    points: number;
    dailyStreak: number;
    createdAt: string;
    productivityScore: number;
    scoreBreakdown?: ProductivityBreakdown;
  };
  topTargets: TargetWithProgress[];
  pendingTasks: Task[];
  upcomingReminders: ReminderLite[];
  projects: DashboardProjects;
  contributionGrid: {
    days: number;
    cells: ContributionCell[];
  };
};

/** Payload of GET /api/progress. */
export type ProgressData = {
  user: {
    id: string;
    fullName: string;
    avatar: string | null;
    points: number;
    dailyStreak: number;
    productivityScore: number;
    scoreBreakdown?: ProductivityBreakdown;
  };
  targetBreakdown: TargetWithProgress[];
  tasksCompletedLast30Days: ContributionCell[];
  pointsDistribution: {
    high: number;
    medium: number;
    low: number;
  };
};
export type ChatSender = 'USER' | 'AI';

/** Lightweight chat row for the sidebar list. */
export type ChatSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
};

/** A single message inside a chat. */
export type ChatMessage = {
  id: string;
  sender: ChatSender;
  content: string;
  createdAt: string;
};

/** Body of POST /api/ai/chat. */
export type SendMessageArgs = {
  chatId?: string | null;
  content: string;
};

/** Response of POST /api/ai/chat. */
export type SendMessageResponse = {
  chatId: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
};

/** Body of PATCH /api/ai/chats/:id (rename). */
export type RenameChatArgs = {
  title: string;
};

/* ─────────────────────────────────────────────────────────────────── */
/* AI Skill Development Roadmap                                        */
/* ─────────────────────────────────────────────────────────────────── */

export type SkillLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type RoadmapTask = {
  id: string;
  stageId: string;
  title: string;
  description: string | null;
  estimatedTime: string;
  order: number;
  isCompleted: boolean;
  completedAt: string | null;
  convertedTaskId: string | null;
  convertedTask?: {
    id: string;
    title: string;
    isCompleted: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type RoadmapStage = {
  id: string;
  roadmapId: string;
  title: string;
  description: string;
  order: number;
  estimatedTime: string;
  requiredSkills: string[];
  isCompleted: boolean;
  completedTasks: number;
  totalTasks: number;
  progressPercent: number;
  tasks: RoadmapTask[];
  createdAt: string;
  updatedAt: string;
};

export type SkillRoadmap = {
  id: string;
  userId: string;
  title: string;
  description: string;
  desiredSkill: string;
  currentLevel: SkillLevel;
  dailyStudyHours: number;
  preferredDuration: string;
  additionalInfo: string | null;
  totalDuration: string;
  completedTasks: number;
  totalTasks: number;
  progressPercent: number;
  stages: RoadmapStage[];
  createdAt: string;
  updatedAt: string;
};

export type GenerateRoadmapInput = {
  desiredSkill: string;
  currentLevel: SkillLevel;
  dailyStudyHours: number;
  preferredDuration: string;
  additionalInfo?: string | null;
};

export type UpdateRoadmapInput = {
  title?: string;
  description?: string;
  preferredDuration?: string;
  dailyStudyHours?: number;
  additionalInfo?: string | null;
};

export type UpdateStageInput = {
  title?: string;
  description?: string;
  isCompleted?: boolean;
  taskId?: string;
  taskCompleted?: boolean;
};

/* ─────────────────────────────────────────────────────────────────── */
/* AI Resume Builder                                                   */
/* ─────────────────────────────────────────────────────────────────── */

export type ResumeTemplate = 'MODERN' | 'CLASSIC' | 'MINIMAL';

export type ResumeSectionKey =
  | 'summary'
  | 'experience'
  | 'projects'
  | 'education'
  | 'skills'
  | 'certifications'
  | 'achievements'
  | 'languages';

export type ResumePersonalInfo = {
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  address: string;
  linkedin: string;
  github: string;
  website: string;
};

export type ResumeEducationLevel = 'UNIVERSITY' | 'HSC' | 'SSC' | 'OTHER';

export type ResumeEducationItem = {
  id: string;
  level?: ResumeEducationLevel;
  degree: string;
  institution: string;
  cgpa?: string;
  board?: string;
  location: string;
  startDate: string;
  endDate: string;
  details: string;
};

export type ResumeExperienceItem = {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  description: string;
};

export type ResumeProjectItem = {
  id: string;
  name: string;
  technologies: string;
  link: string;
  description: string;
};

export type ResumeCertificationItem = {
  id: string;
  name: string;
  issuer: string;
  date: string;
};

export type ResumeAchievementItem = {
  id: string;
  title: string;
  description: string;
};

export type ResumeLanguageItem = {
  id: string;
  name: string;
  proficiency: string;
};

export type ResumeContent = {
  personalInfo: ResumePersonalInfo;
  summary: string;
  education: ResumeEducationItem[];
  skills: string[];
  experience: ResumeExperienceItem[];
  projects: ResumeProjectItem[];
  certifications: ResumeCertificationItem[];
  achievements: ResumeAchievementItem[];
  languages: ResumeLanguageItem[];
  sectionOrder: ResumeSectionKey[];
};

export type Resume = {
  id: string;
  userId: string;
  title: string;
  template: ResumeTemplate;
  content: ResumeContent;
  createdAt: string;
  updatedAt: string;
};

export type ResumeAiAction =
  | 'generate_summary'
  | 'improve_description'
  | 'improve_project'
  | 'rewrite_experience'
  | 'improve_skills'
  | 'check_grammar';

export type ResumeAiResult = {
  action: ResumeAiAction;
  result: string;
  skills?: string[];
  notes?: string;
};

/* ─────────────────────────────────────────────────────────────────── */
/* Achievement & Badge System                                          */
/* ─────────────────────────────────────────────────────────────────── */

export type AchievementCategory =
  | 'TASK'
  | 'TARGET'
  | 'CONSISTENCY'
  | 'PRODUCTIVITY'
  | 'LEARNING';

export type AchievementItem = {
  id: string;
  code: string;
  title: string;
  description: string;
  requirement: string;
  category: AchievementCategory;
  icon: string;
  metric: string;
  threshold: number;
  currentValue: number;
  progressPercent: number;
  unlocked: boolean;
  unlockedAt: string | null;
};

export type AchievementSummary = {
  total: number;
  unlocked: number;
  locked: number;
  completionPercent: number;
};

export type AchievementsResponse = {
  summary: AchievementSummary;
  achievements: AchievementItem[];
};

/* ─────────────────────────────────────────────────────────────────── */
/* AI Task Priority Recommendation                                     */
/* ─────────────────────────────────────────────────────────────────── */

export type TaskRecommendationItem = {
  taskId: string;
  recommendedRank: number;
  reason: string;
  urgencyLevel: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  recommendationType:
    | 'DEADLINE_URGENT'
    | 'PREREQUISITE_UNLOCKER'
    | 'HIGH_IMPACT'
    | 'QUICK_WIN'
    | 'BALANCED';
  title: string;
  description: string | null;
  priority: Priority;
  deadline: string | null;
  target: {
    id: string;
    title: string;
    priority: Priority;
    deadline: string | null;
  } | null;
  dependencyStatus: 'AVAILABLE';
  completedPrerequisiteCount: number;
  unlocksCount: number;
};

export type TaskRecommendationsResponse = {
  source: 'EDITH_AI' | 'FALLBACK' | 'EMPTY' | 'ALL_BLOCKED';
  generatedAt: string;
  workload: {
    totalPending: number;
    availableCount: number;
    blockedCount: number;
    highPriorityCount: number;
    dueSoonCount: number;
  };
  recommendations: TaskRecommendationItem[];
};
