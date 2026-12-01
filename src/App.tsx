import { ProjectCheckinHistory } from '@/pages/ProjectCheckinHistory';
import { ProjectCheckinStatus } from '@/pages/ProjectCheckinStatus';
import { ProjectCheckin } from '@/pages/ProjectCheckin';
import { ProjectTasks, ProjectTasksRedirect } from '@/pages/ProjectTasks';
import { ProjectTaskDetail } from '@/pages/ProjectTaskDetail';
import { ProjectTeam } from '@/pages/ProjectTeam';
import { RequireAuth } from '@/auth/RequireAuth';
import { Routes, Route } from 'react-router';
import { ProjectList } from '@/pages/ProjectList';
import { Home } from '@/pages/Home';
import { AuthScreens } from '@/pages/AuthScreens';
import { CreateProject } from '@/pages/CreateProject';
import { JoinTeam } from '@/pages/JoinTeam';
import { FinalReport } from '@/pages/FinalReport';
import { ProjectSettings } from '@/pages/ProjectSettings';
import { ProjectClose } from '@/pages/ProjectClose';

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 text-muted-foreground">
      <p className="text-sm">페이지를 찾을 수 없습니다</p>
      <h1 className="text-2xl font-semibold text-foreground">404 — Not Found</h1>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* 랜딩/목록 */}
      <Route path="/" element={<Home />} />
      <Route path="/auth" element={<AuthScreens />} />
      <Route path="/join" element={<JoinTeam />} />

      <Route element={<RequireAuth />}>
      <Route path="/projects" element={<ProjectList />} />
      <Route path="/projects/:projectId" element={<ProjectTasksRedirect />} />
      <Route path="/projects/:projectId/checkin-history" element={<ProjectCheckinHistory />} />
      <Route path="/projects/:projectId/checkin-status" element={<ProjectCheckinStatus />} />
      <Route path="/projects/:projectId/checkin" element={<ProjectCheckin />} />
      <Route path="/projects/:projectId/settings" element={<ProjectSettings />} />
      <Route path="/projects/:projectId/calendar" element={<ProjectTasksRedirect />} />
      <Route path="/projects/:projectId/report" element={<FinalReport />} />
      <Route path="/projects/:projectId/tasks" element={<ProjectTasks />} />
      <Route path="/projects/:projectId/tasks/:taskId" element={<ProjectTaskDetail />} />
      <Route path="/projects/:projectId/members" element={<ProjectTeam />} />
      <Route path="/projects/:projectId/invite" element={<ProjectTeam inviteOnly />} />
      <Route path="/projects/:projectId/close" element={<ProjectClose />} />

      <Route path="/create-project" element={<CreateProject />} />
      </Route>

      {/* 미정의 경로 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
