import { GraduationCap, UserCheck } from 'lucide-react';
import { useRouter } from '../../app/RouterContext.tsx';
import { BrandMark, Button, Card } from '../../shared/ui/index.ts';

/**
 * Sign-in selector keeping strictly TWO sign-in options:
 * Student Sign In and Professor Sign In.
 */
export function LoginPage() {
  const { navigate } = useRouter();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-kle-soft-grey px-4 py-12">
      <Card surface="white" padding="lg" className="w-full max-w-md shadow-sm">
        <div className="flex justify-center">
          <BrandMark />
        </div>

        <h1 className="mt-6 text-center text-xl font-bold text-kle-navy">Sign in to KLE Connect</h1>
        <p className="mt-1.5 text-center text-sm text-kle-muted">
          Choose your portal to continue with mock Stage 3 authentication.
        </p>

        <div className="mt-6 flex flex-col gap-3" role="group" aria-label="Sign in options">
          <Button
            variant="accent"
            size="lg"
            fullWidth
            leftIcon={<GraduationCap className="h-4 w-4" />}
            onClick={() => navigate('/login/student')}
          >
            Student Sign In
          </Button>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            leftIcon={<UserCheck className="h-4 w-4" />}
            onClick={() => navigate('/login/professor')}
          >
            Professor Sign In
          </Button>
        </div>

        <div className="mt-6 text-center">
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
            Return to welcome page
          </Button>
        </div>
      </Card>
    </div>
  );
}
