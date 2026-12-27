/**
 * Centralised route definitions for KLE Connect.
 * Back button visibility policy:
 * - Hidden on Welcome (/), Login selector (/login), Student Login (/login/student), Professor Login (/login/professor)
 * - Visible on inner pages (including signup, request-access, home, admin, dashboards)
 */

export type RouteId =
  | 'intro'
  | 'login'
  | 'login-student'
  | 'login-professor'
  | 'admin-access'
  | 'signup-student'
  | 'request-professor'
  | 'student-dashboard'
  | 'my-registrations'
  | 'event-calendar'
  | 'notifications'
  | 'home'
  | 'events'
  | 'event-details'
  | 'placements'
  | 'placements-manage'
  | 'placement-details'
  | 'announcements'
  | 'assistants'
  | 'representative'
  | 'professor-events'
  | 'professor-event-new'
  | 'professor-event-edit'
  | 'professor-registrations'
  | 'professor-approval-status'
  | 'principal-dashboard'
  | 'principal-approvals'
  | 'placement-officer-dashboard'
  | 'admin'
  | 'about'
  | 'contact'
  | 'design-system';

export interface RouteDefinition {
  id: RouteId;
  pattern: string;
  label: string;
  showBackButton: boolean;
  showAppChrome: boolean;
}

export const ROUTE_TABLE: readonly RouteDefinition[] = [
  { id: 'intro', pattern: '/', label: 'Home', showBackButton: false, showAppChrome: true },
  { id: 'login', pattern: '/login', label: 'Sign In', showBackButton: false, showAppChrome: false },
  {
    id: 'login-student',
    pattern: '/login/student',
    label: 'Student Sign In',
    showBackButton: false,
    showAppChrome: false,
  },
  {
    id: 'login-professor',
    pattern: '/login/professor',
    label: 'Professor Sign In',
    showBackButton: false,
    showAppChrome: false,
  },
  {
    id: 'admin-access',
    pattern: '/admin-access',
    label: 'KLE Connect',
    showBackButton: false,
    showAppChrome: false,
  },
  {
    id: 'signup-student',
    pattern: '/signup/student',
    label: 'Student Sign Up',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'request-professor',
    pattern: '/request-access/professor',
    label: 'Request Professor Access',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'student-dashboard',
    pattern: '/dashboard/student',
    label: 'Student Dashboard',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'my-registrations',
    pattern: '/my-registrations',
    label: 'My Registrations',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'event-calendar',
    pattern: '/calendar',
    label: 'Event Calendar',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'notifications',
    pattern: '/notifications',
    label: 'Notifications',
    showBackButton: true,
    showAppChrome: true,
  },
  { id: 'home', pattern: '/home', label: 'Home', showBackButton: true, showAppChrome: true },
  { id: 'events', pattern: '/events', label: 'Events', showBackButton: true, showAppChrome: true },
  {
    id: 'event-details',
    pattern: '/events/:id',
    label: 'Event Details',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'placements',
    pattern: '/placements',
    label: 'Placements',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'placements-manage',
    pattern: '/placements/manage',
    label: 'Manage Placements',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'placement-details',
    pattern: '/placements/:id',
    label: 'Placement Details',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'announcements',
    pattern: '/announcements',
    label: 'Announcements',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'assistants',
    pattern: '/assistants',
    label: 'AI Assistants',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'representative',
    pattern: '/representative',
    label: 'Professor Dashboard',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'professor-events',
    pattern: '/professor/events',
    label: 'Edit Events',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'professor-event-new',
    pattern: '/professor/events/new',
    label: 'Add Event',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'professor-event-edit',
    pattern: '/professor/events/:id/edit',
    label: 'Edit Event',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'professor-registrations',
    pattern: '/professor/registrations',
    label: 'Manage Registrations / Shortlisting',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'professor-approval-status',
    pattern: '/professor/approval-status',
    label: 'Event Approval Status',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'principal-dashboard',
    pattern: '/dashboard/principal',
    label: 'Principal Dashboard',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'principal-approvals',
    pattern: '/principal/event-approvals',
    label: 'Principal Event Approvals',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'placement-officer-dashboard',
    pattern: '/dashboard/placement-officer',
    label: 'Placement Management',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'admin',
    pattern: '/admin',
    label: 'KLE Connect',
    showBackButton: true,
    showAppChrome: true,
  },
  { id: 'about', pattern: '/about', label: 'About', showBackButton: true, showAppChrome: true },
  {
    id: 'contact',
    pattern: '/contact',
    label: 'Contact',
    showBackButton: true,
    showAppChrome: true,
  },
  {
    id: 'design-system',
    pattern: '/design-system',
    label: 'Design System',
    showBackButton: true,
    showAppChrome: true,
  },
];

export const HEADER_NAV_LINKS: ReadonlyArray<{ to: string; label: string }> = [
  { to: '/home', label: 'Home' },
  { to: '/events', label: 'Events' },
  { to: '/placements', label: 'Placements' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];
