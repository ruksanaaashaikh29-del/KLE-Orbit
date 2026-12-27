import { useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import { AlertBanner, BrandMark, Button, Card, TextInput } from '../../shared/ui/index.ts';

export function StudentLoginPage() {
  const { navigate } = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login('student', email.trim(), password);
      navigate('/dashboard/student');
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-kle-soft-grey px-4 py-12">
      <Card surface="white" padding="lg" className="w-full max-w-md shadow-sm">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        <h1 className="mt-6 text-center text-xl font-bold text-kle-navy">Student Sign In</h1>
        <p className="mt-1 text-center text-sm text-kle-muted">
          Access campus events, placement information, and grounded assistants.
        </p>

        <AlertBanner
          tone="info"
          title="Simulated mock authentication"
          description="Sample student account: student.demo@kle-sample.edu (password: KleMock!2026). New students can register directly below."
          className="mt-5"
        />

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <TextInput
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="name@kle-sample.edu"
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

          {errorMessage && <AlertBanner tone="error" title="Sign-in failed" description={errorMessage} />}

          <Button type="submit" variant="accent" size="lg" fullWidth loading={submitting}>
            Sign in as Student
          </Button>
        </form>

        <div className="mt-6 space-y-2 border-t border-kle-border-subtle pt-4 text-center text-sm">
          <p className="text-kle-muted">
            New student?{' '}
            <button
              type="button"
              onClick={() => navigate('/signup/student')}
              className="font-semibold text-kle-navy underline-offset-4 hover:underline"
            >
              Create student account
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
