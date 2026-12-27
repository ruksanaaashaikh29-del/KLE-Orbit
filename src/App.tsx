import { AppShell } from './app/AppShell.tsx';
import { ErrorBoundary } from './app/ErrorBoundary.tsx';
import { RouterProvider, useRouter } from './app/RouterContext.tsx';
import { AuthProvider, useAuth } from './modules/identity/AuthContext.tsx';
import { AboutPage } from './pages/about/AboutPage.tsx';
import { Button, Card } from './shared/ui/index.ts';
import { AdminDashboardPage } from './pages/admin-dashboard/AdminDashboardPage.tsx';
import { AnnouncementsPage } from './pages/announcements/AnnouncementsPage.tsx';
import { AssistantsPage } from './pages/assistants/AssistantsPage.tsx';
import { AdminAccessPage } from './pages/auth/AdminAccessPage.tsx';
import { LoginPage } from './pages/auth/LoginPage.tsx';
import { ProfessorLoginPage } from './pages/auth/ProfessorLoginPage.tsx';
import { ProfessorRequestPage } from './pages/auth/ProfessorRequestPage.tsx';
import { StudentLoginPage } from './pages/auth/StudentLoginPage.tsx';
import { StudentSignupPage } from './pages/auth/StudentSignupPage.tsx';
import { ContactPage } from './pages/contact/ContactPage.tsx';
import { DesignSystemPage } from './pages/design-system/DesignSystemPage.tsx';
import { EventCalendarPage } from './pages/event-calendar/EventCalendarPage.tsx';
import { EventDetailsPage } from './pages/event-details/EventDetailsPage.tsx';
import { EventsPage } from './pages/events/EventsPage.tsx';
import { HomePage } from './pages/home/HomePage.tsx';
import { MyRegistrationsPage } from './pages/my-registrations/MyRegistrationsPage.tsx';
import { NotificationsPage } from './pages/notifications/NotificationsPage.tsx';
import { PlacementDetailsPage } from './pages/placement-details/PlacementDetailsPage.tsx';
import { PlacementOfficerManagePage } from './pages/placements/PlacementOfficerManagePage.tsx';
import { PlacementsPage } from './pages/placements/PlacementsPage.tsx';
import { PrincipalApprovalsPage } from './pages/principal/PrincipalApprovalsPage.tsx';
import { PrincipalDashboardPage } from './pages/principal/PrincipalDashboardPage.tsx';
import { ProfessorApprovalStatusPage } from './pages/professor/ProfessorApprovalStatusPage.tsx';
import { ProfessorEventFormPage } from './pages/professor/ProfessorEventFormPage.tsx';
import { ProfessorEventsListPage } from './pages/professor/ProfessorEventsListPage.tsx';
import { ProfessorRegistrationsPage } from './pages/professor/ProfessorRegistrationsPage.tsx';
import { RepresentativeDashboardPage } from './pages/representative-dashboard/RepresentativeDashboardPage.tsx';
import { StudentDashboardPage } from './pages/student-dashboard/StudentDashboardPage.tsx';

function GuardedAdminRoute() {
  const { isMainAdmin } = useAuth();
  const { navigate } = useRouter();
  if (!isMainAdmin) {
    return (
      <div className="mx-auto max-w-md py-16">
        <Card surface="white" padding="lg" className="text-center shadow-sm">
          <h1 className="text-xl font-bold text-kle-navy">Page not found</h1>
          <p className="mt-2 text-sm text-kle-muted">
            The page you requested is not available on KLE Connect.
          </p>
          <div className="mt-6">
            <Button variant="primary" size="md" onClick={() => navigate('/')}>
              Return to Home
            </Button>
          </div>
        </Card>
      </div>
    );
  }
  return <AdminDashboardPage />;
}

function ActiveRouteView() {
  const { current } = useRouter();

  switch (current.route.id) {
    case 'intro':
      return <HomePage />;
    case 'login':
      return <LoginPage />;
    case 'login-student':
      return <StudentLoginPage />;
    case 'login-professor':
      return <ProfessorLoginPage />;
    case 'admin-access':
      return <AdminAccessPage />;
    case 'signup-student':
      return <StudentSignupPage />;
    case 'request-professor':
      return <ProfessorRequestPage />;
    case 'student-dashboard':
      return <StudentDashboardPage />;
    case 'my-registrations':
      return <MyRegistrationsPage />;
    case 'event-calendar':
      return <EventCalendarPage />;
    case 'notifications':
      return <NotificationsPage />;
    case 'home':
      return <HomePage />;
    case 'events':
      return <EventsPage />;
    case 'event-details':
      return <EventDetailsPage eventId={current.params.id} />;
    case 'placements':
      return <PlacementsPage />;
    case 'placements-manage':
      return <PlacementOfficerManagePage />;
    case 'placement-details':
      return <PlacementDetailsPage driveId={current.params.id} />;
    case 'announcements':
      return <AnnouncementsPage />;
    case 'assistants':
      return <AssistantsPage />;
    case 'representative':
      return <RepresentativeDashboardPage />;
    case 'professor-events':
      return <ProfessorEventsListPage />;
    case 'professor-event-new':
      return <ProfessorEventFormPage mode="create" />;
    case 'professor-event-edit':
      return <ProfessorEventFormPage mode="edit" eventId={current.params.id} />;
    case 'professor-registrations':
      return <ProfessorRegistrationsPage />;
    case 'professor-approval-status':
      return <ProfessorApprovalStatusPage />;
    case 'principal-dashboard':
      return <PrincipalDashboardPage />;
    case 'principal-approvals':
      return <PrincipalApprovalsPage />;
    case 'placement-officer-dashboard':
      return <PlacementOfficerManagePage />;
    case 'admin':
      return <GuardedAdminRoute />;
    case 'about':
      return <AboutPage />;
    case 'contact':
      return <ContactPage />;
    case 'design-system':
      return <DesignSystemPage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RouterProvider>
          <AppShell>
            <ActiveRouteView />
          </AppShell>
        </RouterProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
