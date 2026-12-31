import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute, PublicOnly } from './components/guards';
import { PrivateLayout } from './components/layout/PrivateLayout';
import { PageSkeleton } from './components/ui/LazySection';
import { useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { FocusTimerProvider } from './context/FocusTimerContext';

// Route-level code splitting (React.lazy) for fast initial load & smooth navigation
const LandingPage = lazy(() => import('./pages/LandingPage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const DashboardHomePage = lazy(() =>
  import('./pages/DashboardHomePage').then((m) => ({ default: m.DashboardHomePage })),
);
const MyProgressPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.MyProgressPage })),
);
const AIAssistantPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.AIAssistantPage })),
);
const RemindersPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.RemindersPage })),
);
const NotesPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.NotesPage })),
);
const CoursesPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.CoursesPage })),
);
const ProjectsPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.ProjectsPage })),
);
const LifePathPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.LifePathPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.ReportsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.SettingsPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/DashboardPlaceholderPage').then((m) => ({ default: m.ProfilePage })),
);
const TargetsPage = lazy(() =>
  import('./pages/TargetsPage').then((m) => ({ default: m.TargetsPage })),
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })),
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const SkillRoadmapPage = lazy(() =>
  import('./pages/SkillRoadmapPage').then((m) => ({ default: m.SkillRoadmapPage })),
);
const ResumeBuilderPage = lazy(() =>
  import('./pages/ResumeBuilderPage').then((m) => ({ default: m.ResumeBuilderPage })),
);
const AchievementsPage = lazy(() =>
  import('./pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const FloatingFocusWidget = lazy(() =>
  import('./components/gamification/FloatingFocusWidget').then((m) => ({
    default: m.FloatingFocusWidget,
  })),
);

export default function App() {
  const { user } = useAuth();
  const serverTheme =
    user?.theme === 'light' || user?.theme === 'dark' ? user.theme : undefined;

  return (
    <ThemeProvider serverTheme={serverTheme}>
      <ToastProvider>
        <FocusTimerProvider>
          <Suspense fallback={<div className="p-6"><PageSkeleton /></div>}>
            <Routes>
              {/* ───── Public ───── */}
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/login"
                element={
                  <PublicOnly>
                    <AuthPage />
                  </PublicOnly>
                }
              />
              <Route
                path="/signup"
                element={
                  <PublicOnly>
                    <AuthPage initialMode="signup" />
                  </PublicOnly>
                }
              />

              {/* ───── Private (gated by ProtectedRoute) ───── */}
              <Route element={<ProtectedRoute />}>
                <Route element={<PrivateLayout />}>
                  <Route path="/dashboard" element={<DashboardHomePage />} />
                  <Route path="/dashboard/my-progress" element={<MyProgressPage />} />
                  <Route path="/dashboard/ai-assistant" element={<AIAssistantPage />} />
                  <Route path="/dashboard/leaderboard" element={<LeaderboardPage />} />
                  <Route path="/leaderboard" element={<LeaderboardPage />} />
                  <Route path="/dashboard/achievements" element={<AchievementsPage />} />
                  <Route path="/dashboard/targets" element={<TargetsPage />} />
                  <Route path="/dashboard/tasks" element={<TasksPage />} />
                  <Route path="/dashboard/skill-roadmap" element={<SkillRoadmapPage />} />
                  <Route path="/dashboard/resume-builder" element={<ResumeBuilderPage />} />
                  <Route path="/dashboard/reminders" element={<RemindersPage />} />
                  <Route path="/dashboard/notes" element={<NotesPage />} />
                  <Route path="/dashboard/courses" element={<CoursesPage />} />
                  <Route path="/dashboard/projects" element={<ProjectsPage />} />
                  <Route path="/dashboard/life-path" element={<LifePathPage />} />
                  <Route path="/dashboard/reports" element={<ReportsPage />} />
                  <Route path="/dashboard/settings" element={<SettingsPage />} />
                  <Route path="/dashboard/profile" element={<ProfilePage />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
          <Suspense fallback={null}>
            <FloatingFocusWidget />
          </Suspense>
        </FocusTimerProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
