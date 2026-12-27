import { Briefcase, CalendarDays, GraduationCap, ShieldCheck, UserCheck } from 'lucide-react';
import { useRouter } from '../../app/RouterContext.tsx';
import { CinematicHero, KLE_DEFAULT_SLIDES } from '../../components/cinematic/CinematicHero.tsx';
import { RevealOnScroll } from '../../components/cinematic/RevealOnScroll.tsx';
import { BrandMark, Button } from '../../shared/ui/index.ts';

const INTRO_PILLARS = [
  {
    title: 'Discover technical and cultural events',
    description:
      'One central place for approved hackathons, technical symposiums, and cultural programmes hosted at KLE College.',
    icon: CalendarDays,
  },
  {
    title: 'Explore placement drives clearly',
    description:
      'Discover concise company roles, required skills, eligibility details, and verified hiring updates kept separate from events.',
    icon: Briefcase,
  },
  {
    title: 'Access reviewed, role-protected information',
    description:
      'A single-college platform with four clear roles, controlled onboarding, and separate editing and publication workflows.',
    icon: ShieldCheck,
  },
];

/**
 * Welcome & 3-slide full-bleed cinematic hero (aligned with v2.0 SCR-01 and Stage 3 entry rule):
 * Strictly two public sign-in options — Student Sign In and Professor Sign In.
 * Zero protected API calls or student/faculty records are fetched before sign-in.
 */
export function IntroPage() {
  const { navigate } = useRouter();

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#F1F5F9_0%,#EFF6FF_60%,#F8FAFC_100%)]">
      <CinematicHero
        slides={KLE_DEFAULT_SLIDES}
        fullBleed
        topBrandSlot={<BrandMark inverted />}
        actions={
          <div
            className="flex flex-wrap gap-3.5"
            role="group"
            aria-label="Sign in options"
          >
            <Button
              variant="accent"
              size="lg"
              className="rounded-full px-7 font-bold shadow-[0_14px_30px_-10px_rgba(249,115,22,0.75)]"
              leftIcon={<GraduationCap className="h-4 w-4" />}
              onClick={() => navigate('/login/student')}
            >
              Student Sign In
            </Button>
            <Button
              variant="outline"
              size="lg"
              leftIcon={<UserCheck className="h-4 w-4" />}
              className="rounded-full border-white/40 bg-white/10 px-7 font-semibold text-kle-white backdrop-blur-sm hover:border-white hover:bg-white/20"
              onClick={() => navigate('/login/professor')}
            >
              Professor Sign In
            </Button>
          </div>
        }
      />

      <section
        aria-labelledby="intro-pillars-heading"
        className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24 lg:px-10"
      >
        <div className="mb-12 max-w-2xl space-y-2">
          <p className="text-xs font-bold tracking-[0.14em] uppercase text-kle-orange-text">
            Built for KLE College
          </p>
          <h2
            id="intro-pillars-heading"
            className="font-display text-3xl leading-tight font-normal text-kle-navy sm:text-[2.6rem]"
          >
            Campus life and career opportunities, brought together
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-10 border-t border-kle-border-subtle pt-10 md:grid-cols-3 md:gap-12">
          {INTRO_PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <RevealOnScroll key={pillar.title} delayMs={idx * 90}>
                <article className="flex flex-col space-y-3.5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-kle-light-blue text-kle-navy">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-[1.45rem] leading-snug font-normal text-kle-navy">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-kle-slate">
                    {pillar.description}
                  </p>
                </article>
              </RevealOnScroll>
            );
          })}
        </div>

        <p className="mt-14 border-t border-kle-border-subtle pt-6 text-center text-xs text-kle-muted">
          Mock authentication is active for pre-database development. Database integration and
          official KLE identity provider setup are scheduled for a later stage.
        </p>
      </section>
    </div>
  );
}
