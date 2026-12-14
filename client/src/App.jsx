import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './lib/auth.jsx';
import AppShell from './components/Layout.jsx';
import { PageLoader } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import Profile from './pages/Profile.jsx';
import NotFound from './pages/NotFound.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import StudentDashboard from './pages/student/Dashboard.jsx';
import Catalog from './pages/student/Catalog.jsx';
import CoursePage from './pages/student/CoursePage.jsx';
import QuizPage from './pages/student/QuizPage.jsx';
import TeacherDashboard from './pages/teacher/Dashboard.jsx';
import CourseEditor from './pages/teacher/CourseEditor.jsx';
import CourseAnalytics from './pages/teacher/CourseAnalytics.jsx';
import StudentDetail from './pages/teacher/StudentDetail.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import { lazy, Suspense } from 'react';

// Projects load as their own chunk so the main bundle stays as it was.
const MyProjects = lazy(() => import('./pages/projects/MyProjects.jsx'));
const ProjectPage = lazy(() => import('./pages/projects/ProjectPage.jsx'));
const TeacherProjects = lazy(() => import('./pages/projects/TeacherProjects.jsx'));
const ProjectManage = lazy(() => import('./pages/projects/ProjectManage.jsx'));
const TeamDetail = lazy(() => import('./pages/projects/TeamDetail.jsx'));
const lazyPage = (Page) => (
  <Suspense fallback={<PageLoader />}>
    <Page />
  </Suspense>
);

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader label="Signing you in" />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  return <Outlet />;
}

function RequireRole({ roles }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}

function RoleHome() {
  const { user } = useAuth();
  if (user.role === 'student') return <StudentDashboard />;
  return <Navigate to={homeFor(user.role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/change-password" element={<ChangePassword />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<RoleHome />} />
          <Route path="/courses" element={<Catalog />} />
          <Route path="/courses/:id" element={<CoursePage />} />
          <Route path="/courses/:id/quiz/:stageId" element={<QuizPage />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route element={<RequireRole roles={['teacher', 'admin']} />}>
            <Route path="/teach" element={<TeacherDashboard />} />
            <Route path="/teach/courses/:id/edit" element={<CourseEditor />} />
            <Route path="/teach/courses/:id/analytics" element={<CourseAnalytics />} />
            <Route path="/teach/courses/:id/students/:studentId" element={<StudentDetail />} />
            <Route path="/teach/projects" element={lazyPage(TeacherProjects)} />
            <Route path="/teach/projects/:id" element={lazyPage(ProjectManage)} />
            <Route path="/teach/projects/:id/teams/:teamId" element={lazyPage(TeamDetail)} />
          </Route>
          <Route element={<RequireRole roles={['student']} />}>
            <Route path="/projects" element={lazyPage(MyProjects)} />
            <Route path="/projects/:id" element={lazyPage(ProjectPage)} />
          </Route>
          <Route element={<RequireRole roles={['admin']} />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
