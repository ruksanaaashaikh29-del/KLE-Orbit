import { Shield } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchAdminSetupStatusApi,
  type AdminSetupStatusPayload,
} from '../../modules/identity/api.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  BrandMark,
  Button,
  Card,
  LoadingState,
  TextInput,
} from '../../shared/ui/index.ts';

/**
 * Private Main Admin access route (`/admin-access`).
 * Intentionally omitted from all public navigation, menus, and sign-in selectors.
 *
 * - When zero Main Admin accounts exist on the server, displays the one-time setup form
 *   protected by the server-only FIRST_ADMIN_SETUP_SECRET environment variable.
 * - Once claimed, first-time setup is permanently disabled and only private sign-in is shown.
 */
export function AdminAccessPage() {
  const { navigate } = useRouter();
  const { login, setupFirstMainAdmin } = useAuth();

  const [statusLoading, setStatusLoading] = useState(true);
  const [routeDisabled, setRouteDisabled] = useState(false);
  const [setupStatus, setSetupStatus] = useState<AdminSetupStatusPayload | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Sign-in state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // First-time setup state
  const [fullName, setFullName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupSecret, setSetupSecret] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      setStatusLoading(true);
      setStatusError(null);
      try {
        const result = await fetchAdminSetupStatusApi();
        if (active) {
          setSetupStatus(result);
        }
      } catch (err) {
        if (active) {
          if (err instanceof ApiClientError && err.statusCode === 404) {
            setRouteDisabled(true);
            return;
          }
          setStatusError(
            err instanceof Error
              ? err.message
              : 'Unable to reach the server.',
          );
        }
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Enter both administrator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login('admin', email.trim(), password);
      navigate('/admin');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to authenticate Main Admin.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFirstTimeSetup = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = 'Enter your full name.';
    if (!setupEmail.trim()) nextErrors.email = 'Enter your administrator email address.';
    if (setupPassword.length < 12) {
      nextErrors.password = 'Choose a password of at least 12 characters.';
    }
    if (confirmPassword !== setupPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!setupSecret.trim()) {
      nextErrors.setupSecret = 'Enter the one-time setup secret from your server environment.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErrorMessage('Please review the highlighted setup fields.');
      return;
    }

    setSubmitting(true);
    try {
      await setupFirstMainAdmin({
        setupSecret: setupSecret.trim(),
        fullName: fullName.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
        confirmPassword,
      });
      setSetupSecret('');
      setSetupPassword('');
      setConfirmPassword('');
      setSetupStatus({ setupAvailable: false, secretConfigured: false });
      navigate('/admin');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        setFieldErrors(err.details ?? {});
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to complete first-time Main Admin setup.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!statusLoading && routeDisabled) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-kle-soft-grey px-4 py-12">
        <Card surface="white" padding="lg" className="w-full max-w-md text-center shadow-sm">
          <h1 className="text-xl font-bold text-kle-navy">Page not found</h1>
          <p className="mt-2 text-sm text-kle-muted">
            The page you requested is not available on KLE Connect.
          </p>
          <div className="mt-6">
            <Button variant="primary" size="md" onClick={() => navigate('/')}>
              Return to Home
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const showSetupForm = Boolean(setupStatus?.setupAvailable);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-kle-soft-grey px-4 py-12">
      <Card surface="white" padding="lg" className="w-full max-w-md shadow-sm">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        {statusLoading ? (
          <div className="mt-6">
            <LoadingState label="Loading..." />
          </div>
        ) : (
          <>

        <div className="mt-5 flex items-center justify-center gap-2 text-kle-navy">
          <Shield className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-xl font-bold">
            {showSetupForm ? 'First-Time Main Admin Setup' : 'Main Admin Private Access'}
          </h1>
        </div>
        <p className="mt-1.5 text-center text-sm text-kle-muted">
          {showSetupForm
            ? 'One-time initialization to claim the sole Main Admin account. Once completed, setup is permanently disabled.'
            : 'Restricted administrative portal. Public Main Admin registration is disabled.'}
        </p>

        {!statusLoading && statusError && (
          <AlertBanner
            tone="error"
            title="Unable to reach server"
            description={statusError}
            className="mt-5"
          />
        )}

        {!statusLoading && !statusError && showSetupForm && (
          <div className="mt-5 space-y-4">
            {!setupStatus?.secretConfigured ? (
              <AlertBanner
                tone="warning"
                title="Setup secret not configured"
                description="Set FIRST_ADMIN_SETUP_SECRET in your server environment variables (never in frontend code) and restart the server before creating the first Main Admin account."
              />
            ) : (
              <AlertBanner
                tone="info"
                title="One-time setup secret required"
                description="Enter the private FIRST_ADMIN_SETUP_SECRET configured in your server environment. After this account is created, setup is permanently locked."
              />
            )}

            <form onSubmit={handleFirstTimeSetup} className="space-y-4" noValidate>
              <TextInput
                label="Full name"
                autoComplete="name"
                placeholder="Enter your full name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={fieldErrors.fullName}
              />
              <TextInput
                label="Administrator email"
                type="email"
                autoComplete="email"
                placeholder="you@domain.edu"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                error={fieldErrors.email}
              />
              <TextInput
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 12 characters"
                required
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                error={fieldErrors.password}
              />
              <TextInput
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirmPassword}
              />
              <TextInput
                label="One-time setup secret"
                type="password"
                autoComplete="off"
                placeholder="Server environment setup secret"
                required
                value={setupSecret}
                onChange={(e) => setSetupSecret(e.target.value)}
                error={fieldErrors.setupSecret}
              />

              {errorMessage && (
                <AlertBanner tone="error" title="Setup blocked" description={errorMessage} />
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!setupStatus?.secretConfigured}
              >
                Create Sole Main Admin Account
              </Button>
            </form>
          </div>
        )}

        {!statusLoading && !statusError && !showSetupForm && (
          <form onSubmit={handleSignIn} className="mt-5 space-y-4" noValidate>
            <TextInput
              label="Administrator email"
              type="email"
              autoComplete="email"
              placeholder="Enter administrator email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextInput
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter administrator password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {errorMessage && (
              <AlertBanner tone="error" title="Access denied" description={errorMessage} />
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
              Sign in to Admin Console
            </Button>
          </form>
        )}

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs font-medium text-kle-muted underline-offset-4 hover:text-kle-navy hover:underline"
          >
            Return to KLE Connect
          </button>
        </div>
          </>
        )}
      </Card>
    </div>
  );
}
