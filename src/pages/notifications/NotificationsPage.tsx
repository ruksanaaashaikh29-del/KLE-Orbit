import {
  Bell,
  Briefcase,
  CalendarCheck,
  CheckCheck,
  ClipboardCheck,
  FileCheck2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchUserNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationCategory,
  type UserNotificationDto,
} from '../../modules/events/workflowApi.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
} from '../../shared/ui/index.ts';

type NotificationFilter =
  | 'ALL'
  | 'UNREAD'
  | 'EVENT_APPROVED'
  | 'EVENT_DECISION'
  | 'REGISTRATION_DECISION'
  | 'PLACEMENT_UPDATE';

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

function getCategoryLabel(category?: NotificationCategory): string {
  switch (category) {
    case 'EVENT_APPROVED':
      return 'Approved Event';
    case 'EVENT_DECISION':
      return 'Approval Decision';
    case 'REGISTRATION_DECISION':
      return 'Registration Update';
    case 'PLACEMENT_UPDATE':
      return 'Placement Update';
    default:
      return 'Notification';
  }
}

function renderCategoryIcon(category?: NotificationCategory) {
  switch (category) {
    case 'EVENT_APPROVED':
      return <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />;
    case 'EVENT_DECISION':
      return <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />;
    case 'REGISTRATION_DECISION':
      return <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />;
    case 'PLACEMENT_UPDATE':
      return <Briefcase className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />;
    default:
      return <Bell className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />;
  }
}

export function NotificationsPage() {
  const { isAuthenticated } = useAuth();
  const { navigate } = useRouter();
  const [notifications, setNotifications] = useState<UserNotificationDto[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('ALL');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchUserNotificationsApi();
      setNotifications(data);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load your notifications.',
      );
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const filtered = notifications.filter((note) => {
    if (filter === 'ALL') return true;
    if (filter === 'UNREAD') return !note.isRead;
    return note.category === filter;
  });

  async function handleMarkRead(note: UserNotificationDto) {
    if (note.isRead) return;
    try {
      const updated = await markNotificationReadApi(note.notificationId);
      setNotifications((prev) =>
        prev.map((item) => (item.notificationId === updated.notificationId ? updated : item)),
      );
    } catch {
      // Leave current state intact on transient error
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setUpdating(true);
    try {
      await markAllNotificationsReadApi();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    } finally {
      setUpdating(false);
    }
  }

  async function handleOpenTarget(note: UserNotificationDto) {
    await handleMarkRead(note);
    if (note.category === 'EVENT_APPROVED' && note.eventId) {
      navigate(`/events/${encodeURIComponent(note.eventId)}`);
      return;
    }
    if (note.category === 'EVENT_DECISION') {
      navigate('/professor/approval-status');
      return;
    }
    if (note.category === 'REGISTRATION_DECISION') {
      navigate('/my-registrations');
      return;
    }
    if (note.category === 'PLACEMENT_UPDATE') {
      navigate(
        note.driveId ? `/placements/${encodeURIComponent(note.driveId)}` : '/placements',
      );
      return;
    }
    if (note.eventId) {
      navigate(`/events/${encodeURIComponent(note.eventId)}`);
    }
  }

  function getActionLabel(note: UserNotificationDto): string | null {
    if (note.category === 'EVENT_APPROVED' && note.eventId) return 'View Event Details';
    if (note.category === 'EVENT_DECISION') return 'View Approval Status';
    if (note.category === 'REGISTRATION_DECISION') return 'View My Registrations';
    if (note.category === 'PLACEMENT_UPDATE') {
      return note.driveId ? 'View Placement Drive' : 'View Placements';
    }
    if (note.eventId) return 'View Event Details';
    return null;
  }

  const filterTabs: Array<{ id: NotificationFilter; label: string }> = [
    { id: 'ALL', label: `All (${notifications.length})` },
    { id: 'UNREAD', label: `Unread (${unreadCount})` },
    { id: 'EVENT_APPROVED', label: 'Events' },
    { id: 'REGISTRATION_DECISION', label: 'Registrations' },
    { id: 'PLACEMENT_UPDATE', label: 'Placements' },
    { id: 'EVENT_DECISION', label: 'Approvals' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="In-app alerts for approved KLE events, approval decisions, registration updates, and relevant placement updates."
        actions={
          isAuthenticated && unreadCount > 0 ? (
            <Button
              variant="outline"
              size="sm"
              loading={updating}
              onClick={() => void handleMarkAllRead()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all as read
            </Button>
          ) : undefined
        }
      />

      <AlertBanner
        tone="info"
        title="Simulated in-app notifications · Mock delivery"
        description="Notifications are delivered strictly inside KLE Connect in mock mode until final integration decisions are approved. Duplicate alerts are prevented automatically. No email, SMS, or external messaging provider is connected."
      />

      {!isAuthenticated && (
        <EmptyState
          title="Sign in to view notifications"
          description="Notifications are private to your account. Please sign in to check updates for your events, registrations, and placements."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="primary" size="sm" onClick={() => navigate('/login/student')}>
                Student Sign In
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate('/login/professor')}>
                Professor Sign In
              </Button>
            </div>
          }
        />
      )}

      {isAuthenticated && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3">
            {filterTabs.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={filter === item.id ? 'primary' : 'outline'}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          {loading && <LoadingState label="Loading notifications..." />}

          {!loading && errorMessage && (
            <ErrorState
              title="Unable to load notifications"
              description={errorMessage}
              onRetry={() => void loadNotifications()}
            />
          )}

          {!loading && !errorMessage && filtered.length === 0 && (
            <EmptyState
              title={filter === 'ALL' ? 'No notifications yet' : 'No matching notifications'}
              description={
                filter === 'ALL'
                  ? 'Approved events at KLE College, approval decisions, registration updates, and relevant placement updates will appear here.'
                  : 'Try switching back to All to see other updates.'
              }
            />
          )}

          {!loading && !errorMessage && filtered.length > 0 && (
            <div className="grid gap-3">
              {filtered.map((note) => {
                const actionLabel = getActionLabel(note);
                return (
                  <Card
                    key={note.notificationId}
                    padding="md"
                    className={
                      note.isRead
                        ? 'opacity-90'
                        : 'border-kle-navy/35 bg-kle-light-blue/30'
                    }
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3">
                        {renderCategoryIcon(note.category)}
                        <div className="min-w-0 space-y-1">
                          <MetadataRow
                            items={[
                              note.isRead ? 'Read' : 'Unread',
                              getCategoryLabel(note.category),
                              note.organisingCollegeName ?? '',
                              note.deliveryStatus === 'DELIVERED' ? 'Delivered (Mock)' : '',
                            ]}
                          />
                          <p className="text-sm font-semibold text-kle-navy">{note.title}</p>
                          <p className="text-sm text-kle-slate">{note.message}</p>
                          <p className="text-xs text-kle-muted tabular-nums">
                            {formatTime(note.createdAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {actionLabel && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleOpenTarget(note)}
                          >
                            {actionLabel}
                          </Button>
                        )}
                        {!note.isRead && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleMarkRead(note)}
                          >
                            Mark read
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
