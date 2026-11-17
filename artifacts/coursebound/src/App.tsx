import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import WorkspacePage from '@/pages/workspace';
import MaterialsPage from '@/pages/materials';
import InstructorPage from '@/pages/instructor';
import FilesPage from '@/pages/files';
import InstructorPreviewPage from '@/pages/instructor-preview';
import PrivacyPage from '@/pages/privacy';
import SharedChatsPage from '@/pages/shared-chats';
import ClassroomPage from '@/pages/classroom';
import LoginPage from '@/pages/auth/login';
import RegisterPage from '@/pages/auth/register';
import ChangePasswordPage from '@/pages/auth/change-password';
import ForgotPasswordPage from '@/pages/auth/forgot-password';
import { AuthProvider, useAuth } from '@workspace/auth-web';
import { ClassroomAccessProvider, useClassroomAccess } from '@/lib/classroom-access';
import { Shell } from '@/components/shell';
import { AppStateProvider, useAppState } from '@/lib/app-state';
import { safeReturnTo, withReturn } from '@/lib/return-to';
import { Redirect, Route, Switch, useLocation, useSearch, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient();

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/login" component={LoginPage} />
        <Route path="/register" component={RegisterPage} />
        {/* Public recovery for signed-out users; outside the password-change guard. */}
        <Route path="/forgot-password" component={ForgotPasswordPage} />
        <Route path="/account/password" component={ChangePasswordPage} />
        {/* Public static samples; deliberately outside the password-change guard and grants no access. */}
        <Route path="/instructor-preview"><Shell><InstructorPreviewPage /></Shell></Route>
        <Route>
          <PasswordChangeGuard>
            <Shell>
              <Switch>
                <Route path="/" component={HomePage} />
                <Route path="/materials" component={MaterialsPage} />
                <Route path="/instructor" component={InstructorPage} />
                <Route path="/files" component={FilesPage} />
                <Route path="/classroom" component={ClassroomPage} />
                <Route path="/privacy" component={PrivacyPage} />
                <Route path="/shared-chats" component={SharedChatsPage} />
                <Route component={NotFound} />
              </Switch>
            </Shell>
          </PasswordChangeGuard>
        </Route>
      </Switch>
    </RoutedErrorBoundary>
  );
}

/** Initial passwords must be replaced before real app content; privacy and the public sample preview are exempt. */
function PasswordChangeGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { mode } = useAppState();
  const [location] = useLocation();
  const search = useSearch();
  if (mode === 'online' && user?.mustChangePassword && location !== '/privacy') {
    return <Redirect to={withReturn('/account/password', safeReturnTo(location + (search ? `?${search}` : '')))} replace />;
  }
  return <>{children}</>;
}

function HomePage() {
  const { isInstructor } = useClassroomAccess();
  const search = useSearch();
  // Instructors keep their own private tutor topics; /?topics or /?chat=ID opens them.
  const ownTopics = /(^|&)(chat|topics)=/.test(search);
  return isInstructor && !ownTopics ? <Redirect to="/instructor" replace /> : <WorkspacePage />;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function BrowserSession({ children }: { children: ReactNode }) {
  const { mode } = useAppState();
  return <AuthProvider enabled={mode === 'online'} basePath={import.meta.env.BASE_URL}>{children}</AuthProvider>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppStateProvider>
          <BrowserSession>
            <ClassroomAccessProvider>
              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
                <Router />
              </WouterRouter>
            </ClassroomAccessProvider>
          </BrowserSession>
        </AppStateProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
