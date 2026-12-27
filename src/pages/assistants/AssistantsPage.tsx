import { Bot, Briefcase, Calendar, Megaphone, Send, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { AiAnnouncementTicker } from '../../components/announcements/AiAnnouncementTicker.tsx';
import {
  buildDynamicAnnouncementFeed,
  SAMPLE_APPROVED_EVENT_RESULTS,
} from '../../modules/announcements/feed.ts';
import {
  fetchChatbotStatusApi,
  sendChatbotMessageApi,
  type ChatbotSourceRef,
} from '../../modules/chatbot/api.ts';
import { fetchEventsApi, type EventSummary } from '../../modules/events/api.ts';
import {
  fetchMyRegistrationsApi,
  getRegistrationStatusLabel,
} from '../../modules/events/registrationApi.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { fetchPlacementsApi, type PlacementDriveDto } from '../../modules/placements/api.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  ErrorState,
  LoadingState,
  PageHeader,
  SectionHeader,
  TextInput,
} from '../../shared/ui/index.ts';

type AiFeatureTab = 'EVENTS' | 'PLACEMENTS' | 'ANNOUNCEMENTS';

interface StructuredEventRecommendation {
  eventName: string;
  category: string;
  organisingCollege: string;
  dateTime: string;
  venue: string;
  eligibility: string;
  registrationDeadline: string;
  registrationLink: string;
  href?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  refused?: boolean;
  sources?: ChatbotSourceRef[];
  recommendations?: StructuredEventRecommendation[];
  prepGuide?: {
    concept: string;
    example: string;
    howToPrepare: string;
    practiceQuestions: string[];
  };
}

const PUBLIC_SAMPLE_EVENTS: readonly StructuredEventRecommendation[] = [
  {
    eventName: 'Sample Technical Workshop — Cloud & Web Systems (Demo)',
    category: 'Technical',
    organisingCollege: 'KLE College (as stored in approved sample record)',
    dateTime: '18 Jan 2027, 10:00 AM',
    venue: 'Main Auditorium (Sample)',
    eligibility: 'Open to registered students (Sample)',
    registrationDeadline: '15 Jan 2027, 5:00 PM',
    registrationLink: 'Unavailable — sign in to register on Events page',
    href: '/events',
  },
  {
    eventName: 'Sample Cultural Competition — Performing Arts Showcase (Demo)',
    category: 'Cultural',
    organisingCollege: 'KLE College (as stored in approved sample record)',
    dateTime: '24 Jan 2027, 2:00 PM',
    venue: 'Open Air Theatre (Sample)',
    eligibility: 'Individual or team entry (Sample)',
    registrationDeadline: 'Unavailable',
    registrationLink: 'Unavailable — sign in to register on Events page',
    href: '/events',
  },
];

const EVENT_STARTER_PROMPTS = [
  'Recommend upcoming Technical and Cultural events',
  'Check my event registration status',
  'What are the registration deadlines and FAQs?',
];

const PLACEMENT_STARTER_PROMPTS = [
  'Show approved placement drives and eligibility',
  'How should I prepare for technical interviews?',
  'Explain data structures for placement prep',
];

function formatDateOrUnavailable(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'Unavailable' : d.toLocaleString();
}

export function AssistantsPage() {
  const { isAuthenticated, user } = useAuth();
  const { navigate } = useRouter();
  const isStudent = Boolean(user?.roles.some((r) => r.role === 'STUDENT'));

  const [activeTab, setActiveTab] = useState<AiFeatureTab>('EVENTS');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [drives, setDrives] = useState<PlacementDriveDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [accessNote, setAccessNote] = useState<string | null>(null);

  const [eventMessages, setEventMessages] = useState<ChatMessage[]>([
    {
      id: 'evt-welcome',
      role: 'assistant',
      text: 'Welcome to AI Event Assistance (mock grounded provider). Visitors may browse approved public event details. Sign in as a Student to check your own registration status (Pending, Selected, Not Selected, or Cancelled).',
    },
  ]);
  const [placementMessages, setPlacementMessages] = useState<ChatMessage[]>([
    {
      id: 'plc-welcome',
      role: 'assistant',
      text: 'Welcome to AI Placement Drive Assistance (mock grounded provider). Verified KLE Connect drive facts are strictly separated from general career preparation guidance. I never guarantee offers, invent salaries/dates, or submit applications.',
    },
  ]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evtRes, plcRes] = await Promise.allSettled([
        fetchEventsApi({ category: 'ALL', collegeId: 'ALL' }),
        fetchPlacementsApi({ search: '', collegeId: 'ALL' }),
      ]);
      if (evtRes.status === 'fulfilled') setEvents(evtRes.value.events);
      if (plcRes.status === 'fulfilled') setDrives(plcRes.value.drives);

      if (!isAuthenticated) {
        setAccessNote(null);
        return;
      }

      const [statusRes] = await Promise.allSettled([fetchChatbotStatusApi()]);
      if (statusRes.status === 'rejected') {
        setAccessNote(
          'Student-specific AI status lookups and placement assistance are restricted to active student accounts.',
        );
      } else {
        setAccessNote(null);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const tickerItems = useMemo(
    () =>
      buildDynamicAnnouncementFeed({
        events,
        drives,
        results: SAMPLE_APPROVED_EVENT_RESULTS,
      }),
    [events, drives],
  );

  const buildEventRecommendations = (): StructuredEventRecommendation[] => {
    if (events.length === 0) return [...PUBLIC_SAMPLE_EVENTS];
    return events.slice(0, 3).map((e) => ({
      eventName: e.title,
      category: e.displayCategory === 'CULTURAL' ? 'Cultural' : 'Technical',
      organisingCollege: e.hostCollegeName || 'Unavailable',
      dateTime: formatDateOrUnavailable(e.startAt),
      venue: e.venue || 'Unavailable',
      eligibility: e.eligibilityText || 'Unavailable',
      registrationDeadline: 'Unavailable',
      registrationLink: `/events/${encodeURIComponent(e.eventId)}`,
      href: `/events/${encodeURIComponent(e.eventId)}`,
    }));
  };

  async function handleEventPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (trimmed.length < 2 || sending) return;
    setSendError(null);
    setInput('');
    setEventMessages((prev) => [...prev, { id: `eu-${Date.now()}`, role: 'user', text: trimmed }]);

    const lower = trimmed.toLowerCase();
    const isStatusQuery =
      lower.includes('my registration') ||
      lower.includes('registration status') ||
      lower.includes('am i selected') ||
      lower.includes('cancel');

    if (isStatusQuery && (!isAuthenticated || !isStudent)) {
      setEventMessages((prev) => [
        ...prev,
        {
          id: `eb-${Date.now()}`,
          role: 'assistant',
          refused: true,
          text: 'Student sign-in is required to look up your own registration status (Pending, Selected, Not Selected, or Cancelled). I cannot access another student’s personal records or change registrations without explicit confirmation.',
        },
      ]);
      return;
    }

    if (isStatusQuery) {
      setSending(true);
      try {
        const myRegs = await fetchMyRegistrationsApi();
        const summaryText =
          myRegs.length === 0
            ? 'You currently have no event registrations on your account. Visit the Events page to browse approved events and submit a registration (your explicit confirmation is always required).'
            : [
                `Found ${myRegs.length} registration record(s) linked strictly to your authenticated Student account (statuses: Pending, Selected, Not Selected, Cancelled):`,
                ...myRegs.map(
                  (r) => `• ${r.eventName} — ${r.registrationType} — Status: ${getRegistrationStatusLabel(r.status)}`,
                ),
                'Note: Attendance is never inferred from registration records.',
              ].join('\n');
        setEventMessages((prev) => [
          ...prev,
          {
            id: `eb-${Date.now()}`,
            role: 'assistant',
            text: summaryText,
            sources: [
              {
                kind: 'EVENT',
                id: 'my-reg',
                title: 'Open My Registrations',
                branchName: 'KLE College',
                href: '/my-registrations',
              },
            ],
          },
        ]);
      } catch (err) {
        setSendError(err instanceof Error ? err.message : 'Unable to fetch your registration status.');
      } finally {
        setSending(false);
      }
      return;
    }

    if (lower.includes('recommend') || lower.includes('upcoming') || lower.includes('event')) {
      const recs = buildEventRecommendations();
      setEventMessages((prev) => [
        ...prev,
        {
          id: `eb-${Date.now()}`,
          role: 'assistant',
          text: isAuthenticated && events.length > 0
            ? 'Here are approved events currently stored in KLE Connect. Missing optional fields are marked Unavailable rather than guessed.'
            : 'Showing clearly labelled public sample event records (sign in to browse live approved event records and register).',
          recommendations: recs,
        },
      ]);
      return;
    }

    if (isAuthenticated && isStudent) {
      setSending(true);
      try {
        const reply = await sendChatbotMessageApi(trimmed);
        setEventMessages((prev) => [
          ...prev,
          {
            id: `eb-${Date.now()}`,
            role: 'assistant',
            text: reply.reply,
            refused: reply.refused,
            sources: reply.sources,
          },
        ]);
      } catch (err) {
        setSendError(err instanceof Error ? err.message : 'Unable to get a response right now.');
      } finally {
        setSending(false);
      }
      return;
    }

    setEventMessages((prev) => [
      ...prev,
      {
        id: `eb-${Date.now()}`,
        role: 'assistant',
        text: 'Public event FAQs are limited to approved event listings. Ask to "Recommend upcoming Technical and Cultural events" to inspect the structured event output, or sign in with a Student account for personal registration status.',
      },
    ]);
  }

  async function handlePlacementPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (trimmed.length < 2 || sending) return;
    if (!isAuthenticated || !isStudent) {
      setSendError('Sign in with an active Student account to use AI Placement Drive Assistance.');
      return;
    }
    setSendError(null);
    setInput('');
    setPlacementMessages((prev) => [...prev, { id: `pu-${Date.now()}`, role: 'user', text: trimmed }]);

    const lower = trimmed.toLowerCase();
    const isPrep =
      lower.includes('prepare') ||
      lower.includes('interview') ||
      lower.includes('data structure') ||
      lower.includes('resume') ||
      lower.includes('explain');

    if (isPrep) {
      setPlacementMessages((prev) => [
        ...prev,
        {
          id: `pb-${Date.now()}`,
          role: 'assistant',
          text: 'General preparation guidance (clearly separate from verified KLE Connect placement-drive facts):',
          prepGuide: {
            concept:
              'Structured problem-solving combines clear requirement clarification, core computer science fundamentals (arrays, hash maps, trees, SQL, OS basics), and concise communication of trade-offs.',
            example:
              'When asked to check duplicate registration numbers, compare an O(n²) nested loop against an O(n) Set/hash lookup and explain why uniqueness constraints matter in production databases.',
            howToPrepare:
              'Revise one core topic per day, solve 2–3 timed problems while explaining your reasoning aloud, review your project architecture end-to-end, and prepare honest answers about what you built and tested.',
            practiceQuestions: [
              'Walk me through a project challenge you faced and how you debugged it.',
              'What is the difference between linear search and hash-based lookup in time/space complexity?',
              'How would you design validation to prevent duplicate form submissions?',
            ],
          },
        },
      ]);
      return;
    }

    setSending(true);
    try {
      const reply = await sendChatbotMessageApi(trimmed);
      setPlacementMessages((prev) => [
        ...prev,
        {
          id: `pb-${Date.now()}`,
          role: 'assistant',
          text: `${reply.reply}\n\nNote: This assistant never guarantees placement, selection, or job offers, and cannot submit applications.`,
          refused: reply.refused,
          sources: reply.sources,
        },
      ]);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to get a placement response right now.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (activeTab === 'EVENTS') {
      void handleEventPrompt(input);
    } else if (activeTab === 'PLACEMENTS') {
      void handlePlacementPrompt(input);
    }
  }

  const messages = activeTab === 'EVENTS' ? eventMessages : placementMessages;
  const starterPrompts = activeTab === 'EVENTS' ? EVENT_STARTER_PROMPTS : PLACEMENT_STARTER_PROMPTS;

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Features"
        description="KLE Connect provides exactly three scoped AI features: AI Event Assistance, AI Placement Drive Assistance, and AI Announcement."
      />

      <AlertBanner
        tone="info"
        title="Scope lock: Exactly three mock AI features"
        description="All factual answers retrieve from approved KLE Connect records only. Missing fields are labelled Unavailable. No feature guarantees offers, modifies registrations silently, or exposes another student’s data."
      />

      {/* Exact 3 approved AI feature tabs */}
      <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'EVENTS'}
          onClick={() => {
            setSendError(null);
            setActiveTab('EVENTS');
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'EVENTS'
              ? 'bg-kle-navy text-kle-white'
              : 'border border-kle-border-subtle bg-kle-white text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy'
          }`}
        >
          <Calendar className="h-4 w-4" aria-hidden="true" />
          <span>1. AI Event Assistance</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'PLACEMENTS'}
          onClick={() => {
            setSendError(null);
            setActiveTab('PLACEMENTS');
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'PLACEMENTS'
              ? 'bg-kle-navy text-kle-white'
              : 'border border-kle-border-subtle bg-kle-white text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy'
          }`}
        >
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          <span>2. AI Placement Drive Assistance</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ANNOUNCEMENTS'}
          onClick={() => {
            setSendError(null);
            setActiveTab('ANNOUNCEMENTS');
          }}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === 'ANNOUNCEMENTS'
              ? 'bg-kle-navy text-kle-white'
              : 'border border-kle-border-subtle bg-kle-white text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy'
          }`}
        >
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          <span>3. AI Announcement</span>
        </button>
      </div>

      {loading && <LoadingState label="Checking access and loading approved records..." />}

      {activeTab === 'ANNOUNCEMENTS' && (
        <div className="space-y-5">
          <SectionHeader
            title="AI Announcement Ticker"
            description="Written public-information ticker with three fixed categories: Upcoming Events, Important Updates, and Winners and Achievements."
            action={
              <Button variant="primary" size="sm" onClick={() => navigate('/announcements')}>
                Open Full Announcements View
              </Button>
            }
          />
          <AiAnnouncementTicker items={tickerItems} />
        </div>
      )}

      {activeTab === 'PLACEMENTS' && (!isAuthenticated || !isStudent) && (
        <div className="space-y-4">
          <ErrorState
            title="Student sign in required"
            description={
              accessNote ||
              'AI Placement Drive Assistance is available to active signed-in Student accounts.'
            }
          />
          <div className="flex justify-center">
            <Button variant="primary" onClick={() => navigate('/login/student')}>
              Student Sign In
            </Button>
          </div>
        </div>
      )}

      {(activeTab === 'EVENTS' || (activeTab === 'PLACEMENTS' && isAuthenticated && isStudent)) && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2" aria-label="Suggested prompts">
            {starterPrompts.map((prompt) => (
              <Button
                key={prompt}
                type="button"
                variant="outline"
                size="sm"
                disabled={sending}
                onClick={() =>
                  activeTab === 'EVENTS'
                    ? void handleEventPrompt(prompt)
                    : void handlePlacementPrompt(prompt)
                }
              >
                {prompt}
              </Button>
            ))}
          </div>

          <Card padding="md" className="space-y-4">
            <div
              role="log"
              aria-live="polite"
              aria-label="Assistant conversation"
              className="max-h-[520px] space-y-4 overflow-y-auto pr-1"
            >
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-kle-light-blue text-kle-navy">
                        <Bot className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <div
                      className={`max-w-[90%] space-y-3 rounded-xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-kle-navy text-kle-white'
                          : msg.refused
                            ? 'border border-kle-warning-border bg-kle-warning-bg text-kle-navy'
                            : 'border border-kle-border-subtle bg-kle-soft-grey/70 text-kle-slate'
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.text}</p>

                      {/* Exact 8-field AI Event Assistance recommendation structure */}
                      {msg.recommendations && msg.recommendations.length > 0 && (
                        <div className="space-y-3">
                          {msg.recommendations.map((rec, i) => (
                            <div
                              key={`${rec.eventName}-${i}`}
                              className="overflow-x-auto rounded-lg border border-kle-border-subtle bg-kle-white p-3"
                            >
                              <table className="w-full min-w-[420px] text-left text-xs">
                                <tbody className="divide-y divide-kle-border-subtle">
                                  <tr><th className="w-40 py-1.5 pr-3 font-semibold text-kle-navy">Event Name</th><td className="py-1.5 font-medium text-kle-slate">{rec.eventName}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Category</th><td className="py-1.5 text-kle-slate">{rec.category}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Organising College</th><td className="py-1.5 text-kle-slate">{rec.organisingCollege}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Date &amp; Time</th><td className="py-1.5 text-kle-slate">{rec.dateTime}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Venue</th><td className="py-1.5 text-kle-slate">{rec.venue}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Eligibility</th><td className="py-1.5 text-kle-slate">{rec.eligibility}</td></tr>
                                  <tr><th className="py-1.5 pr-3 font-semibold text-kle-navy">Registration Deadline</th><td className="py-1.5 text-kle-slate">{rec.registrationDeadline}</td></tr>
                                  <tr>
                                    <th className="py-1.5 pr-3 font-semibold text-kle-navy">Registration Link</th>
                                    <td className="py-1.5 text-kle-slate">
                                      {rec.href && rec.registrationLink.startsWith('/') ? (
                                        <button
                                          type="button"
                                          onClick={() => navigate(rec.href!)}
                                          className="font-semibold text-kle-navy underline hover:text-kle-orange-text"
                                        >
                                          Open event details
                                        </button>
                                      ) : (
                                        rec.registrationLink
                                      )}
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Exact 4-part AI Placement Drive Assistance preparation structure */}
                      {msg.prepGuide && (
                        <div className="space-y-2 rounded-lg border border-kle-border-subtle bg-kle-white p-3 text-xs text-kle-slate">
                          <CardTitle as="h3" className="text-sm">Structured Preparation Guide (General Advice)</CardTitle>
                          <p><strong className="text-kle-navy">1. Concept:</strong> {msg.prepGuide.concept}</p>
                          <p><strong className="text-kle-navy">2. Practical Example:</strong> {msg.prepGuide.example}</p>
                          <p><strong className="text-kle-navy">3. How to Prepare:</strong> {msg.prepGuide.howToPrepare}</p>
                          <div>
                            <strong className="text-kle-navy">4. Practice Questions:</strong>
                            <ul className="mt-1 list-disc space-y-1 pl-5">
                              {msg.prepGuide.practiceQuestions.map((q) => (
                                <li key={q}>{q}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {msg.sources.map((src) => (
                            <button
                              key={`${src.kind}-${src.id}`}
                              type="button"
                              onClick={() => navigate(src.href)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-kle-border-subtle bg-kle-white px-2.5 py-1 text-xs font-medium text-kle-navy transition-colors hover:border-kle-navy/40 hover:bg-kle-light-blue/60"
                            >
                              {src.kind === 'EVENT' ? (
                                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{src.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {sendError && (
              <AlertBanner tone="error" title="Request blocked or failed" description={sendError} />
            )}

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3 border-t border-kle-border-subtle pt-4 sm:flex-row sm:items-end"
            >
              <div className="flex-1">
                <TextInput
                  label={
                    activeTab === 'EVENTS'
                      ? 'Ask AI Event Assistance'
                      : 'Ask AI Placement Drive Assistance'
                  }
                  placeholder={
                    activeTab === 'EVENTS'
                      ? 'Ask about upcoming events, eligibility, deadlines, or your status...'
                      : 'Ask about approved placement drives or interview preparation...'
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={sending}
                />
              </div>
              <Button type="submit" variant="primary" loading={sending} className="sm:mb-0.5">
                <Send className="h-4 w-4" aria-hidden="true" />
                Send
              </Button>
            </form>
          </Card>

          <Card padding="md" className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-kle-navy" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-kle-muted">
              Verified KLE Connect facts and general preparation advice are strictly separated.
              This prototype uses mock records only and cannot alter accounts, submit job
              applications, or silently change event registrations.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
