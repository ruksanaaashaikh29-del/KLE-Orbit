import { useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import { AlertBanner, BrandMark, Button, Card, TextInput } from '../../shared/ui/index.ts';

/**
 * Shared public sign-in page for BOTH Principal and Professor roles.
 * Also provides first-time Principal activation via Main Admin-issued activation credential.
 * Main Admin is blocked from this page and uses the private `/admin-access` route.
 */
export function ProfessorLoginPage() {
  const { navigate } = useRouter();
  const { login, activatePrincipal } = useAuth();
  const [mode, setMode] = useState<'SIGN_IN' | 'ACTIVATE_PRINCIPAL'>('SIGN_IN');

  // Sign-in state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Principal activation state
  const [actEmail, setActEmail] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your official email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login('professor', email.trim(), password);
      const isPrincipalUser = user.roles.some((role) => role.isBranchPrincipal === true);
      if (isPrincipalUser) {
        navigate('/dashboard/principal');
      } else {
        navigate('/representative');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to sign in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrincipalActivation = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!actEmail.trim() || !activationCode.trim() || newPassword.length < 8) {
      setErrorMessage('Enter official email, activation credential, and a personal password (8+ chars).');
      return;
    }

    setSubmitting(true);
    try {
      await activatePrincipal({
        email: actEmail.trim(),
        activationCode: activationCode.trim(),
        password: newPassword,
      });
      navigate('/dashboard/principal');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to activate Principal account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-kle-soft-grey px-4 py-12">
      <Card surface="white" padding="lg" className="w-full max-w-md shadow-sm">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        <h1 className="mt-6 text-center text-xl font-bold text-kle-navy">Professor Sign In</h1>
        <p className="mt-1 text-center text-sm text-kle-muted">
          Shared sign-in portal for Principal and Professor accounts.
        </p>

        {/* Switch between normal Sign In and Principal Activation */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-kle-soft-grey p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'SIGN_IN'}
            onClick={() => {
              setMode('SIGN_IN');
              setErrorMessage(null);
            }}
            className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors ${
              mode === 'SIGN_IN'
                ? 'bg-kle-white text-kle-navy shadow-xs'
                : 'text-kle-muted hover:text-kle-navy'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ACTIVATE_PRINCIPAL'}
            onClick={() => {
              setMode('ACTIVATE_PRINCIPAL');
              setErrorMessage(null);
            }}
            className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors ${
              mode === 'ACTIVATE_PRINCIPAL'
                ? 'bg-kle-white text-kle-navy shadow-xs'
                : 'text-kle-muted hover:text-kle-navy'
            }`}
          >
            Activate Principal
          </button>
        </div>

        {mode === 'SIGN_IN' ? (
          <>
            <AlertBanner
              tone="info"
              title="Simulated demo accounts (password: KleMock!2026)"
              description="Principal: principal.demo@kle-sample.edu · Professor: professor.demo@kle-sample.edu · Pending Professor: pending.prof@kle-sample.edu"
              className="mt-4"
            />

            <form onSubmit={handleSignIn} className="mt-5 space-y-4" noValidate>
              <TextInput
                label="Official email"
                type="email"
                autoComplete="email"
                placeholder="faculty@kle-sample.edu"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextInput
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {errorMessage && (
                <AlertBanner tone="error" title="Access denied" description={errorMessage} />
              )}

              <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
                Sign in
              </Button>
            </form>
          </>
        ) : (
          <>
            <AlertBanner
              tone="info"
              title="Demo Principal activation credential"
              description="Email: principal.new@kle-sample.edu · Activation credential: KLE-PRIN-ACT-2026"
              className="mt-4"
            />

            <form onSubmit={handlePrincipalActivation} className="mt-5 space-y-4" noValidate>
              <TextInput
                label="Official Principal email"
                type="email"
                placeholder="principal.new@kle-sample.edu"
                required
                value={actEmail}
                onChange={(e) => setActEmail(e.target.value)}
              />
              <TextInput
                label="Activation credential"
                placeholder="e.g. KLE-PRIN-ACT-2026"
                required
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value)}
              />
              <TextInput
                label="Set personal password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />

              {errorMessage && (
                <AlertBanner tone="error" title="Activation failed" description={errorMessage} />
              )}

              <Button type="submit" variant="accent" size="lg" fullWidth loading={submitting}>
                Activate Principal Account
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 space-y-2 border-t border-kle-border-subtle pt-4 text-center text-sm">
          <p className="text-kle-muted">
            Have a Principal invitation code?{' '}
            <button
              type="button"
              onClick={() => navigate('/request-access/professor')}
              className="font-semibold text-kle-navy underline-offset-4 hover:underline"
            >
              Create Account
            </button>
          </p>
          <p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs font-medium text-kle-muted underline-offset-4 hover:text-kle-navy hover:underline"
            >
              Return to welcome page
            </button>
          </p>
        </div>
      </Card>
    </div>
  );
}
