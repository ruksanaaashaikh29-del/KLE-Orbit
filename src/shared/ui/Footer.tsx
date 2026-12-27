import { useRouter } from '../../app/RouterContext.tsx';

export function Footer() {
  const { navigate } = useRouter();

  return (
    <footer className="mt-auto border-t border-kle-border-subtle bg-kle-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-7 text-sm text-kle-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="max-w-lg">
          <p className="font-semibold text-kle-navy">KLE Connect</p>
          <p className="mt-1 text-xs leading-relaxed">
            Single-college prototype for technical events, cultural events, and placement-drive
            information. Mock authentication and dummy data only — no job applications or payments.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium"
        >
          <button
            type="button"
            onClick={() => navigate('/about')}
            className="whitespace-nowrap text-kle-navy underline-offset-4 hover:underline"
          >
            About
          </button>
          <button
            type="button"
            onClick={() => navigate('/contact')}
            className="whitespace-nowrap text-kle-navy underline-offset-4 hover:underline"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="whitespace-nowrap text-kle-navy underline-offset-4 hover:underline"
          >
            Introduction
          </button>
          <button
            type="button"
            onClick={() => navigate('/design-system')}
            className="whitespace-nowrap text-kle-navy underline-offset-4 hover:underline"
          >
            Design system
          </button>
        </nav>
      </div>
    </footer>
  );
}
