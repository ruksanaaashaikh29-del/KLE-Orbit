import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ImageOff,
  Mail,
  MapPin,
  Plus,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { eventPosterTransitionStyle } from '../../components/cinematic/viewTransition.ts';
import { SAMPLE_APPROVED_EVENT_RESULTS } from '../../modules/announcements/feed.ts';
import { fetchEventDetailApi, type EventDetail } from '../../modules/events/api.ts';
import {
  createRegistrationApi,
  getRegistrationStatusLabel,
  type EventRegistrationDto,
  type RegistrationType,
} from '../../modules/events/registrationApi.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import { UserRole } from '../../shared/types/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  SectionHeader,
  SelectField,
  TextInput,
} from '../../shared/ui/index.ts';

interface TeamMemberDraft {
  id: string;
  fullName: string;
  registerNumber: string;
  phoneNumber: string;
  semester: string;
}

const SEMESTER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8].map((sem) => ({
  value: String(sem),
  label: `Semester ${sem}`,
}));

function formatFullDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Date & time TBD';
  }
  return date.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function makeEmptyMember(index: number): TeamMemberDraft {
  return {
    id: `member-${Date.now()}-${index}`,
    fullName: '',
    registerNumber: '',
    phoneNumber: '',
    semester: '',
  };
}

export function EventDetailsPage({ eventId }: { eventId?: string }) {
  const { navigate } = useRouter();
  const { user, isAuthenticated } = useAuth();
  const isStudent = Boolean(user?.roles.some((role) => role.role === UserRole.STUDENT));

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);

  // Registration form state
  const [showForm, setShowForm] = useState(false);
  const [registrationType, setRegistrationType] = useState<RegistrationType>('INDIVIDUAL');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [semester, setSemester] = useState('');

  const [teamName, setTeamName] = useState('');
  const [leaderName, setLeaderName] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [leaderRegisterNumber, setLeaderRegisterNumber] = useState('');
  const [leaderSemester, setLeaderSemester] = useState('');
  const [members, setMembers] = useState<TeamMemberDraft[]>([makeEmptyMember(1)]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<EventRegistrationDto | null>(null);

  const loadDetail = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      setErrorInfo({ message: 'No event identifier was provided.', statusCode: 400 });
      return;
    }

    setLoading(true);
    setErrorInfo(null);
    try {
      const result = await fetchEventDetailApi(eventId);
      setEvent(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load event details.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Prefill verified profile name when available
  useEffect(() => {
    if (user?.displayName) {
      setFullName((prev) => prev || user.displayName);
      setLeaderName((prev) => prev || user.displayName);
    }
  }, [user]);

  function handleAddMember() {
    if (members.length >= 9) {
      return;
    }
    setMembers((prev) => [...prev, makeEmptyMember(prev.length + 1)]);
  }

  function handleRemoveMember(id: string) {
    setMembers((prev) => (prev.length <= 1 ? prev : prev.filter((member) => member.id !== id)));
  }

  function handleUpdateMember(
    id: string,
    field: keyof Omit<TeamMemberDraft, 'id'>,
    value: string,
  ) {
    setMembers((prev) =>
      prev.map((member) => (member.id === id ? { ...member, [field]: value } : member)),
    );
  }

  async function handleSubmitRegistration(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event) {
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const result =
        registrationType === 'INDIVIDUAL'
          ? await createRegistrationApi({
              eventId: event.eventId,
              registrationType: 'INDIVIDUAL',
              fullName: fullName.trim(),
              phoneNumber: phoneNumber.trim(),
              registerNumber: registerNumber.trim(),
              semester: Number.parseInt(semester, 10),
            })
          : await createRegistrationApi({
              eventId: event.eventId,
              registrationType: 'TEAM',
              teamName: teamName.trim(),
              leaderName: leaderName.trim(),
              leaderPhone: leaderPhone.trim(),
              leaderRegisterNumber: leaderRegisterNumber.trim(),
              leaderSemester: Number.parseInt(leaderSemester, 10),
              members: members.map((member) => ({
                fullName: member.fullName.trim(),
                registerNumber: member.registerNumber.trim() || undefined,
                phoneNumber: member.phoneNumber.trim() || undefined,
                semester: member.semester.trim() || undefined,
              })),
            });

      setConfirmation(result.registration);
      setShowForm(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
        if (err.details) {
          setFieldErrors(err.details);
        }
      } else {
        setFormError(
          err instanceof Error ? err.message : 'Unable to submit registration. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading event details..." />;
  }

  if (errorInfo) {
    const isAuthError = errorInfo.statusCode === 401 || errorInfo.statusCode === 403;
    const isNotFound = errorInfo.statusCode === 404;

    return (
      <div className="space-y-5">
        <ErrorState
          title={
            isAuthError
              ? 'Sign in required'
              : isNotFound
                ? 'Event unavailable'
                : 'Unable to load event details'
          }
          description={
            isNotFound
              ? 'This event does not exist or has not been approved and published for students yet.'
              : errorInfo.message
          }
          onRetry={isAuthError || isNotFound ? undefined : () => void loadDetail()}
        />
        <div className="flex flex-wrap justify-center gap-3">
          {isAuthError ? (
            <>
              <Button variant="primary" onClick={() => navigate('/login/student')}>
                Student Sign In
              </Button>
              <Button variant="secondary" onClick={() => navigate('/login/professor')}>
                Professor Sign In
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => navigate('/events')}>
              Browse approved events
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!event) {
    return null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={event.title}
        description={`${event.displayCategoryLabel} · ${event.eventType} · Organised by ${event.hostCollegeName}`}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/events')}>
            All events
          </Button>
        }
      />

      {event.isSyntheticSample && (
        <AlertBanner
          tone="info"
          title="Simulated mock data"
          description="This record is a clearly labelled synthetic placeholder for testing. Event registrations are stored in simulated in-memory storage and reset on server restart."
        />
      )}

      {/* Poster & Core Facts (Organising College and Event Venue strictly separate) */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card padding="none" className="overflow-hidden rounded-2xl lg:col-span-1">
          <div
            style={eventPosterTransitionStyle(event.eventId)}
            className="flex aspect-[4/3] w-full items-center justify-center bg-[radial-gradient(ellipse_at_75%_22%,rgba(249,115,22,0.45),transparent_50%),linear-gradient(150deg,#091933_0%,#102A56_58%,#1E3A6E_100%)] lg:aspect-auto lg:h-full lg:min-h-[280px]"
          >
            {event.posterUrl ? (
              <img
                src={event.posterUrl}
                alt={`Poster for ${event.title}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 px-6 py-8 text-center text-slate-100">
                <ImageOff className="h-8 w-8 text-orange-300" aria-hidden="true" />
                <p className="text-sm font-semibold text-kle-white">Poster not yet supplied</p>
                <p className="text-xs text-slate-200/85">
                  An approved event poster will appear here once uploaded and verified.
                </p>
              </div>
            )}
          </div>
        </Card>

        <Card padding="lg" className="lg:col-span-2">
          <MetadataRow
            className="mb-4"
            items={[
              event.displayCategoryLabel,
              event.eventType,
              event.lifecycleStatus,
              event.isSyntheticSample ? 'Sample data' : '',
            ]}
          />

          <SectionHeader title="Event overview" />

          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
              <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
                <Building2 className="h-4 w-4 text-kle-navy" aria-hidden="true" />
                Organising college
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-kle-navy">
                {event.hostCollegeOfficialName}
              </dd>
            </div>

            <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
              <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
                <MapPin className="h-4 w-4 text-kle-navy" aria-hidden="true" />
                Event venue
              </dt>
              <dd className="mt-1.5 text-sm font-semibold text-kle-navy">
                {event.venue || 'Venue not supplied yet'}
              </dd>
            </div>

            <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
              <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
                <CalendarClock className="h-4 w-4 text-kle-navy" aria-hidden="true" />
                Date and time
              </dt>
              <dd className="mt-1.5 space-y-1 text-sm text-kle-slate tabular-nums">
                <p>
                  <span className="font-medium text-kle-navy">Starts:</span>{' '}
                  {formatFullDateTime(event.startAt)}
                </p>
                {event.endAt && (
                  <p>
                    <span className="font-medium text-kle-navy">Ends:</span>{' '}
                    {formatFullDateTime(event.endAt)}
                  </p>
                )}
              </dd>
            </div>

            <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
              <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
                <Users className="h-4 w-4 text-kle-navy" aria-hidden="true" />
                Eligibility / participation scope
              </dt>
              <dd className="mt-1.5 text-sm text-kle-slate">
                {event.eligibilityText || 'Not supplied yet'}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      {/* Description & Participation Details */}
      <Card padding="lg" className="space-y-6">
        <section className="space-y-2">
          <CardTitle as="h2">Description</CardTitle>
          <p className="text-sm leading-relaxed text-kle-slate">
            {event.description || 'Description has not been supplied yet.'}
          </p>
        </section>

        <section className="space-y-2 border-t border-kle-border-subtle pt-5">
          <CardTitle as="h2">Participation instructions</CardTitle>
          <p className="text-sm leading-relaxed text-kle-slate">
            {event.participationInstructions ??
              'Not supplied yet. Please refer to the approved contact details below for participation guidance.'}
          </p>
        </section>

        {(event.seatInfo || event.teamSizeRule) && (
          <dl className="grid gap-4 border-t border-kle-border-subtle pt-5 sm:grid-cols-2">
            {event.seatInfo && (
              <div>
                <dt className="text-sm font-semibold text-kle-navy">Seat information</dt>
                <dd className="mt-1 text-sm text-kle-slate">{event.seatInfo}</dd>
              </div>
            )}
            {event.teamSizeRule && (
              <div>
                <dt className="text-sm font-semibold text-kle-navy">Team-size rule</dt>
                <dd className="mt-1 text-sm text-kle-slate">{event.teamSizeRule}</dd>
              </div>
            )}
          </dl>
        )}
      </Card>

      {/* Approved Contact Details */}
      <Card padding="lg" className="space-y-3">
        <CardTitle as="h2" className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-kle-navy" aria-hidden="true" />
          Approved contact details
        </CardTitle>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-kle-muted">Organiser name</dt>
            <dd className="mt-1 font-medium text-kle-navy">
              {event.organiserName || 'Not supplied yet'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-kle-muted">Contact details</dt>
            <dd className="mt-1 text-kle-slate">
              {event.organiserContact || 'Pending official contact'}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Stage 8 Internal Event Registration Section */}
      {!event.registrationAvailable ? (
        <AlertBanner
          tone="info"
          title="Registration unavailable"
          description={event.registrationPolicyNote}
        />
      ) : confirmation ? (
        <Card
          padding="lg"
          className="border-emerald-300 bg-kle-success-bg/70 space-y-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-6 w-6 shrink-0 text-kle-success-text"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-kle-navy">Registration successful!</h2>
              <p className="text-sm text-kle-slate">
                Your simulated registration has been recorded inside KLE Connect. Registrations are
                not sent directly to the organising college.
              </p>
            </div>
          </div>

          <dl className="grid gap-3 rounded-lg border border-emerald-200 bg-kle-white p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-kle-muted">Event name</dt>
              <dd className="mt-0.5 font-semibold text-kle-navy">{confirmation.eventName}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Organising college</dt>
              <dd className="mt-0.5 font-medium text-kle-slate">
                {confirmation.organisingCollegeName}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Registration date</dt>
              <dd className="mt-0.5 text-kle-slate tabular-nums">
                {formatFullDateTime(confirmation.registeredAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-kle-muted">Current status</dt>
              <dd className="mt-0.5 font-semibold text-kle-navy">
                {getRegistrationStatusLabel(confirmation.status)}
              </dd>
            </div>
            {confirmation.registrationType === 'TEAM' && confirmation.teamName && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-kle-muted">Team</dt>
                <dd className="mt-0.5 text-kle-slate">
                  {confirmation.teamName} ({confirmation.members.length + 1} participants) · Unified
                  team outcome; status updates will be sent to the team leader.
                </dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => navigate('/my-registrations')}>
              View My Registrations
            </Button>
            <Button variant="outline" onClick={() => navigate('/events')}>
              Browse more events
            </Button>
          </div>
        </Card>
      ) : (
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <CardTitle as="h2" className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-kle-navy" aria-hidden="true" />
                Event registration
              </CardTitle>
              <p className="text-sm text-kle-muted">{event.registrationPolicyNote}</p>
            </div>
            {isStudent && !showForm && (
              <Button variant="accent" onClick={() => setShowForm(true)}>
                Register for event
              </Button>
            )}
          </div>

          {!isAuthenticated ? (
            <div className="space-y-4">
              <AlertBanner
                tone="info"
                title="Student sign-up required to register"
                description="You can freely view all event details. Please sign up or sign in with an active student account to submit an individual or team registration."
              />
              <div className="flex flex-wrap gap-3">
                <Button variant="accent" onClick={() => navigate('/signup/student')}>
                  Student Sign Up
                </Button>
                <Button variant="primary" onClick={() => navigate('/login/student')}>
                  Student Sign In
                </Button>
              </div>
            </div>
          ) : !isStudent ? (
            <AlertBanner
              tone="info"
              title="Student accounts only"
              description="Only active student accounts can submit event registrations. Faculty accounts may manage events from the Professor Dashboard."
            />
          ) : (
            showForm && (
              <form
                onSubmit={(e) => void handleSubmitRegistration(e)}
                className="space-y-5 border-t border-kle-border-subtle pt-5"
                noValidate
              >
                <AlertBanner
                  tone="warning"
                  title="Demonstration storage active"
                  description="Do not submit real personal details, phone numbers, or official roll numbers while mock storage is enabled."
                />
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-kle-navy">
                    Registration type
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={registrationType === 'INDIVIDUAL' ? 'primary' : 'outline'}
                      aria-pressed={registrationType === 'INDIVIDUAL'}
                      onClick={() => {
                        setRegistrationType('INDIVIDUAL');
                        setFormError(null);
                        setFieldErrors({});
                      }}
                    >
                      Individual
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={registrationType === 'TEAM' ? 'primary' : 'outline'}
                      aria-pressed={registrationType === 'TEAM'}
                      onClick={() => {
                        setRegistrationType('TEAM');
                        setFormError(null);
                        setFieldErrors({});
                      }}
                    >
                      Team
                    </Button>
                  </div>
                </fieldset>

                {formError && (
                  <AlertBanner
                    tone="error"
                    title="Unable to complete registration"
                    description={formError}
                  />
                )}

                {registrationType === 'INDIVIDUAL' ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextInput
                      label="Full Name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      error={fieldErrors.fullName}
                      placeholder="Enter your full name"
                      required
                    />
                    <TextInput
                      label="Phone Number"
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      error={fieldErrors.phoneNumber}
                      placeholder="e.g. +91 9876543210"
                      required
                    />
                    <TextInput
                      label="Register Number"
                      value={registerNumber}
                      onChange={(e) => setRegisterNumber(e.target.value)}
                      error={fieldErrors.registerNumber}
                      placeholder="e.g. 01FE22BCS001"
                      required
                    />
                    <SelectField
                      label="Semester"
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      options={SEMESTER_OPTIONS}
                      placeholder="Select semester"
                      error={fieldErrors.semester}
                      required
                    />
                  </div>
                ) : (
                  <div className="space-y-5">
                    <AlertBanner
                      tone="info"
                      title="One team leader submits all team details"
                      description="Team selection outcomes are unified across the entire team (no individual member decisions). Status updates are sent to the team leader."
                    />

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <TextInput
                          label="Team Name"
                          value={teamName}
                          onChange={(e) => setTeamName(e.target.value)}
                          error={fieldErrors.teamName}
                          placeholder="Enter your team name"
                          required
                        />
                      </div>
                      <TextInput
                        label="Team Leader Full Name"
                        value={leaderName}
                        onChange={(e) => setLeaderName(e.target.value)}
                        error={fieldErrors.leaderName}
                        placeholder="Team leader full name"
                        required
                      />
                      <TextInput
                        label="Team Leader Phone Number"
                        type="tel"
                        value={leaderPhone}
                        onChange={(e) => setLeaderPhone(e.target.value)}
                        error={fieldErrors.leaderPhone}
                        placeholder="e.g. +91 9876543210"
                        required
                      />
                      <TextInput
                        label="Team Leader Register Number"
                        value={leaderRegisterNumber}
                        onChange={(e) => setLeaderRegisterNumber(e.target.value)}
                        error={fieldErrors.leaderRegisterNumber}
                        placeholder="e.g. 01FE22BCS001"
                        required
                      />
                      <SelectField
                        label="Team Leader Semester"
                        value={leaderSemester}
                        onChange={(e) => setLeaderSemester(e.target.value)}
                        options={SEMESTER_OPTIONS}
                        placeholder="Select semester"
                        error={fieldErrors.leaderSemester}
                        required
                      />
                    </div>

                    <div className="space-y-3 border-t border-kle-border-subtle pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-kle-navy">
                          Team members ({members.length})
                        </h3>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAddMember}
                          disabled={members.length >= 9}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          Add member
                        </Button>
                      </div>

                      {fieldErrors.members && (
                        <p role="alert" className="text-xs font-medium text-kle-error-text">
                          {fieldErrors.members}
                        </p>
                      )}

                      <div className="space-y-3">
                        {members.map((member, index) => (
                          <div
                            key={member.id}
                            className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/50 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold uppercase tracking-wide text-kle-navy">
                                Member #{index + 1}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(member.id)}
                                disabled={members.length <= 1}
                                aria-label={`Remove team member ${index + 1}`}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-kle-error-text hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Remove
                              </button>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <TextInput
                                label="Full Name"
                                value={member.fullName}
                                onChange={(e) =>
                                  handleUpdateMember(member.id, 'fullName', e.target.value)
                                }
                                error={fieldErrors[`members.${index}.fullName`]}
                                placeholder="Member full name"
                                required
                              />
                              <TextInput
                                label="Register Number"
                                value={member.registerNumber}
                                onChange={(e) =>
                                  handleUpdateMember(member.id, 'registerNumber', e.target.value)
                                }
                                error={fieldErrors[`members.${index}.registerNumber`]}
                                placeholder="Optional register number"
                              />
                              <TextInput
                                label="Phone Number"
                                type="tel"
                                value={member.phoneNumber}
                                onChange={(e) =>
                                  handleUpdateMember(member.id, 'phoneNumber', e.target.value)
                                }
                                error={fieldErrors[`members.${index}.phoneNumber`]}
                                placeholder="Optional phone number"
                              />
                              <SelectField
                                label="Semester"
                                value={member.semester}
                                onChange={(e) =>
                                  handleUpdateMember(member.id, 'semester', e.target.value)
                                }
                                options={SEMESTER_OPTIONS}
                                placeholder="Optional"
                                error={fieldErrors[`members.${index}.semester`]}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button type="submit" variant="accent" loading={submitting}>
                    {registrationType === 'TEAM'
                      ? 'Submit team registration'
                      : 'Submit registration'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => {
                      setShowForm(false);
                      setFormError(null);
                      setFieldErrors({});
                    }}
                  >
                    Cancel
                  </Button>
                  <span className="text-xs text-kle-muted">
                    Simulated mock persistence — no real submission is dispatched.
                  </span>
                </div>
              </form>
            )
          )}
        </Card>
      )}

      {/* Separate Approved Event Results & Winners (never inferred from registrations) */}
      {(() => {
        const approvedResults = SAMPLE_APPROVED_EVENT_RESULTS.filter(
          (r) =>
            r.approvalStatus === 'APPROVED' &&
            (r.eventId === eventId || (event && r.eventTitle.toLowerCase() === event.title.toLowerCase())),
        );
        return (
          <Card padding="lg" className="space-y-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-kle-orange" aria-hidden="true" />
              <CardTitle as="h2">Approved Event Results &amp; Winners</CardTitle>
            </div>
            <p className="text-xs text-kle-muted">
              Event results are stored separately from event registrations and Student accounts.
              Only approved result records are shown; not every event has three winners.
            </p>
            {approvedResults.length === 0 ? (
              <p className="rounded-lg border border-dashed border-kle-border bg-kle-soft-grey/50 px-4 py-3 text-sm text-kle-muted">
                No approved event results have been published for this event yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {approvedResults.map((res) => (
                  <div
                    key={res.resultId}
                    className="rounded-lg border border-kle-border-subtle bg-kle-light-blue/40 p-3.5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-kle-orange-text">
                      {res.position} Place · Sample
                    </p>
                    <p className="mt-1 text-sm font-semibold text-kle-navy">
                      {res.recipientLabel}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );
      })()}
    </div>
  );
}
