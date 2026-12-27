import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { setInMemoryTokenProvider } from '../../shared/api/client.ts';
import { UserRole, type AuthenticatedPrincipal } from '../../shared/types/index.ts';
import {
  activatePrincipalApi,
  loginApi,
  logoutApi,
  setupFirstMainAdminApi,
  signupStudentApi,
  type FirstMainAdminSetupInput,
  type PrincipalActivationInput,
  type StudentSignupInput,
} from './api.ts';

interface AuthContextValue {
  user: AuthenticatedPrincipal | null;
  isAuthenticated: boolean;
  isMainAdmin: boolean;
  isBranchPrincipal: boolean;
  isProfessor: boolean;
  isStudent: boolean;
  canReviewProfessorRequests: boolean;
  login: (
    portal: 'student' | 'professor' | 'admin',
    email: string,
    password: string,
  ) => Promise<AuthenticatedPrincipal>;
  activatePrincipal: (input: PrincipalActivationInput) => Promise<AuthenticatedPrincipal>;
  setupFirstMainAdmin: (input: FirstMainAdminSetupInput) => Promise<AuthenticatedPrincipal>;
  signupStudent: (input: StudentSignupInput) => Promise<AuthenticatedPrincipal>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Stores the opaque session token strictly in JS memory (never localStorage/sessionStorage).
 * Backend remains the sole authority for authentication and role permissions.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const tokenRef = useRef<string | null>(null);
  const [user, setUser] = useState<AuthenticatedPrincipal | null>(null);

  setInMemoryTokenProvider(() => tokenRef.current);

  const login = useCallback(
    async (portal: 'student' | 'professor' | 'admin', email: string, password: string) => {
      const session = await loginApi({ portal, email, password });
      tokenRef.current = session.token;
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const activatePrincipal = useCallback(async (input: PrincipalActivationInput) => {
    const session = await activatePrincipalApi(input);
    tokenRef.current = session.token;
    setUser(session.user);
    return session.user;
  }, []);

  const setupFirstMainAdmin = useCallback(async (input: FirstMainAdminSetupInput) => {
    const session = await setupFirstMainAdminApi(input);
    tokenRef.current = session.token;
    setUser(session.user);
    return session.user;
  }, []);

  const signupStudent = useCallback(async (input: StudentSignupInput) => {
    const session = await signupStudentApi(input);
    tokenRef.current = session.token;
    setUser(session.user);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokenRef.current) {
        await logoutApi();
      }
    } finally {
      tokenRef.current = null;
      setUser(null);
    }
  }, []);

  const isMainAdmin = Boolean(
    user?.roles.some((assignment) => assignment.role === UserRole.SUPER_ADMIN),
  );
  const isBranchPrincipal = Boolean(
    user?.roles.some((assignment) => assignment.isBranchPrincipal === true) && !isMainAdmin,
  );
  const isProfessor = Boolean(
    user?.roles.some((assignment) => assignment.role === UserRole.TEACHER) &&
      !isMainAdmin &&
      !isBranchPrincipal,
  );
  const isStudent = Boolean(
    user?.roles.every((assignment) => assignment.role === UserRole.STUDENT),
  );
  const canReviewProfessorRequests = isMainAdmin || isBranchPrincipal;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isMainAdmin,
      isBranchPrincipal,
      isProfessor,
      isStudent,
      canReviewProfessorRequests,
      login,
      activatePrincipal,
      setupFirstMainAdmin,
      signupStudent,
      logout,
    }),
    [
      user,
      isMainAdmin,
      isBranchPrincipal,
      isProfessor,
      isStudent,
      canReviewProfessorRequests,
      login,
      activatePrincipal,
      setupFirstMainAdmin,
      signupStudent,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
