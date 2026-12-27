import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { HEADER_NAV_LINKS } from '../../app/routes.ts';
import { useRouter } from '../../app/RouterContext.tsx';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { BrandMark } from './BrandMark.tsx';
import { Button } from './Button.tsx';

/**
 * Fixed 74px 3-zone top navigation bar:
 * [Brand wordmark] — [Concise single-line nav links with underline wipe] — [Primary Sign in / Sign out action]
 *
 * Over the full-bleed /home hero it starts transparent with crisp white type and a hairline border,
 * then settles into a frosted light surface with KLE navy typography once scrolled past 30vh.
 * On inner routes it uses a crisp solid KLE navy bar for effortless hierarchy.
 */
export function Header() {
  const { current, navigate } = useRouter();
  const { isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHeroOverlayRoute = current.route.id === 'home' || current.route.id === 'intro';

  useEffect(() => {
    if (!isHeroOverlayRoute || typeof window === 'undefined') {
      setScrolled(false);
      return;
    }

    const onScroll = () => {
      const threshold = Math.max(180, window.innerHeight * 0.28);
      setScrolled(window.scrollY > threshold);
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isHeroOverlayRoute]);

  const useLightFrosted = isHeroOverlayRoute && scrolled;
  const useTransparentHero = isHeroOverlayRoute && !scrolled;

  const handleNav = (to: string) => {
    setMobileOpen(false);
    navigate(to);
  };

  const handleAuthAction = async () => {
    setMobileOpen(false);
    if (isAuthenticated) {
      await logout();
      navigate('/');
      return;
    }
    navigate('/login');
  };

  return (
    <header
      className={[
        'z-40 transition-all duration-300',
        isHeroOverlayRoute ? 'fixed inset-x-0 top-0' : 'sticky top-0',
        useTransparentHero
          ? 'border-b border-white/15 bg-gradient-to-b from-[#08152C]/55 to-transparent text-kle-white'
          : useLightFrosted
            ? 'border-b border-kle-border-subtle/80 bg-white/88 text-kle-navy shadow-sm backdrop-blur-md'
            : 'border-b border-white/15 bg-kle-navy text-kle-white shadow-xs',
      ].join(' ')}
    >
      <div className="mx-auto flex h-[74px] max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-10">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/home')}
          className="inline-flex min-h-[40px] shrink-0 items-center rounded-lg whitespace-nowrap"
          aria-label="KLE Connect home"
        >
          <BrandMark inverted={!useLightFrosted} />
        </button>

        {/* Zone 2: Concise single-line nav links with left-to-right underline wipe */}
        <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
          {HEADER_NAV_LINKS.map((link) => {
            const isActive =
              current.pathname === link.to ||
              (link.to !== '/home' && current.pathname.startsWith(`${link.to}/`));
            return (
              <button
                key={link.to}
                type="button"
                onClick={() => handleNav(link.to)}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'kle-nav-link shrink-0 whitespace-nowrap py-2 text-[0.9rem] font-semibold tracking-[-0.01em] transition-colors duration-200',
                  useLightFrosted
                    ? isActive
                      ? 'text-kle-navy'
                      : 'text-kle-slate/80 hover:text-kle-navy'
                    : isActive
                      ? 'text-kle-white'
                      : 'text-slate-100/85 hover:text-kle-white',
                ].join(' ')}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden md:block">
            <Button
              variant={useLightFrosted ? 'primary' : 'accent'}
              size="sm"
              className="rounded-full px-5 font-semibold"
              onClick={handleAuthAction}
            >
              {isAuthenticated ? 'Sign out' : 'Sign in'}
            </Button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={[
              'inline-flex h-11 w-11 items-center justify-center rounded-lg transition-colors md:hidden',
              useLightFrosted
                ? 'text-kle-navy hover:bg-kle-light-blue'
                : 'text-kle-white hover:bg-white/10',
            ].join(' ')}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className={[
            'border-t px-4 py-3 backdrop-blur-md md:hidden',
            useLightFrosted
              ? 'border-kle-border-subtle bg-white/95 text-kle-navy'
              : 'border-white/15 bg-kle-navy-hover/95 text-kle-white',
          ].join(' ')}
        >
          <div className="flex flex-col gap-1">
            {HEADER_NAV_LINKS.map((link) => {
              const isActive = current.pathname === link.to;
              return (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => handleNav(link.to)}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'min-h-[44px] rounded-lg px-3.5 py-2.5 text-left text-sm font-semibold transition-colors',
                    useLightFrosted
                      ? isActive
                        ? 'bg-kle-light-blue text-kle-navy'
                        : 'text-kle-slate hover:bg-kle-light-blue/60 hover:text-kle-navy'
                      : isActive
                        ? 'bg-white/15 text-kle-white'
                        : 'text-slate-100 hover:bg-white/10 hover:text-kle-white',
                  ].join(' ')}
                >
                  {link.label}
                </button>
              );
            })}
            <div
              className={[
                'mt-2 border-t pt-3',
                useLightFrosted ? 'border-kle-border-subtle' : 'border-white/15',
              ].join(' ')}
            >
              <Button variant="accent" fullWidth onClick={handleAuthAction}>
                {isAuthenticated ? 'Sign out' : 'Sign in'}
              </Button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
