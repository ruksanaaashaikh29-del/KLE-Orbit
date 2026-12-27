import type { ReactNode } from 'react';
import { MAIN_CONTENT_ID } from '../shared/accessibility/index.ts';
import { BackButton } from '../shared/ui/BackButton.tsx';
import { Footer } from '../shared/ui/Footer.tsx';
import { Header } from '../shared/ui/Header.tsx';
import { useRouter } from './RouterContext.tsx';

export function AppShell({ children }: { children: ReactNode }) {
  const { current, goBack } = useRouter();

  if (!current.route.showAppChrome) {
    return (
      <div className="min-h-screen bg-kle-soft-grey">
        <a href={`#${MAIN_CONTENT_ID}`} className="skip-link">
          Skip to main content
        </a>
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="outline-none">
          {children}
        </main>
      </div>
    );
  }

  const isFullBleedHome = current.route.id === 'home' || current.route.id === 'intro';

  return (
    <div className="flex min-h-screen flex-col bg-kle-soft-grey">
      <a href={`#${MAIN_CONTENT_ID}`} className="skip-link">
        Skip to main content
      </a>
      <Header />
      {!isFullBleedHome && current.route.showBackButton && <BackButton onBack={goBack} />}
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={
          isFullBleedHome
            ? 'w-full flex-1 outline-none'
            : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 outline-none sm:px-6'
        }
      >
        {children}
      </main>
      <Footer />
    </div>
  );
}
