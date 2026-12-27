import { ArrowRight, Bot, Briefcase, Building2, Calendar, CalendarDays } from 'lucide-react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  AlertBanner,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
} from '../../shared/ui/index.ts';

interface PlatformCapability {
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  icon: typeof CalendarDays;
}

const PLATFORM_CAPABILITIES: readonly PlatformCapability[] = [
  {
    title: 'Events',
    description:
      'Discover approved Hackathons, Technical, and Cultural events hosted at KLE College. Each listing separates organising college and event venue, displays eligibility and instructions, and includes approved contact details.',
    ctaLabel: 'Browse Events',
    to: '/events',
    icon: CalendarDays,
  },
  {
    title: 'Common Event Calendar',
    description:
      'View upcoming approved KLE College events in one shared monthly calendar. Filter by event category to plan ahead and open full Event Details directly from any calendar entry.',
    ctaLabel: 'Open Event Calendar',
    to: '/calendar',
    icon: Calendar,
  },
  {
    title: 'Placement Information',
    description:
      'Keep placement drives, eligibility criteria, compensation where supplied, screening stages, and authorised placement outcomes in a dedicated section separate from event categories.',
    ctaLabel: 'View Placements',
    to: '/placements',
    icon: Briefcase,
  },
  {
    title: 'AI Assistance',
    description:
      'Logged-in students can use the read-only AI Chatbot for answers grounded in approved KLE Connect events and placement records, along with general resume and interview guidance. It cannot approve events, register students, or change records.',
    ctaLabel: 'Open AI Chatbot',
    to: '/assistants',
    icon: Bot,
  },
];

export function AboutPage() {
  const { navigate } = useRouter();

  return (
    <div className="space-y-8">
      <PageHeader
        title="About KLE Connect"
        description="A shared campus platform bringing verified events, a common event calendar, authorised placement information, and student guidance together for KLE College."
      />

      <Card padding="lg" className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kle-light-blue text-kle-navy">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-2">
            <h2 className="text-lg font-semibold text-kle-navy">
              One unified platform for KLE College
            </h2>
            <p className="text-sm leading-relaxed text-kle-slate">
              KLE Connect provides one consistent, college-restricted portal so students and staff
              can find reliable campus updates without relying on scattered messages.
            </p>
            <p className="text-sm leading-relaxed text-kle-slate">
              Professors submit campus events and maintain placement records, while the Principal
              oversees faculty invitations, event approvals, and student accounts.
            </p>
          </div>
        </div>
      </Card>

      <section aria-label="What you can find on KLE Connect" className="space-y-4">
        <SectionHeader
          title="What you can find on KLE Connect"
          description="Four core areas designed to keep campus events, placement updates, and student guidance clear and organised."
        />
        <ResponsiveGrid columns={2}>
          {PLATFORM_CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.to} padding="md" className="flex h-full flex-col">
                <CardHeader className="flex flex-row items-start gap-3 space-y-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-kle-light-blue text-kle-navy">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <CardTitle>{item.title}</CardTitle>
                  </div>
                </CardHeader>
                <CardDescription className="mt-3 flex-1 leading-relaxed text-kle-slate">
                  {item.description}
                </CardDescription>
                <CardFooter className="mt-5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(item.to)}
                  >
                    <span>{item.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </ResponsiveGrid>
      </section>

      <AlertBanner
        tone="info"
        title="Simulated preview environment"
        description="Official college records, notifications, support submissions, and the AI Chatbot currently operate on clearly labelled mock interfaces until final backend integrations are approved and configured."
        action={
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/contact')}>
            Contact &amp; Support
          </Button>
        }
      />
    </div>
  );
}
