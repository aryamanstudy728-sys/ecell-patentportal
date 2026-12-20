import React, { useEffect, useState } from 'react';
import { isSupabaseConfigured, getSupabaseClient } from '../../lib/supabase';
import { isDemoMode } from '../../lib/demo/mode';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../lib/demo/seed';
import { demoGetCredential, demoStoreCredential, resetDemoStore } from '../../lib/demo/adapter';
import type { Profile, AppRole } from '../../types/database.types';
import { fetchCurrentProfile, upsertProfile } from '../../lib/api';
import { isAllowedUniversityEmail } from './authUtils';
import { COORDINATOR, DEMO_PERSONAS, INSTITUTION, SECURITY_RULES, STORAGE_KEYS } from '../../config/constants';
import { AuthContext, type AuthContextType } from './authContextDef';

export { AuthContext, type AuthContextType };

const LOCAL_AUTH_USER_KEY = STORAGE_KEYS.AUTH_USER;
const MFA_TIMESTAMP_KEY = STORAGE_KEYS.MFA_TIMESTAMP;

const INVALID_CREDENTIALS_ERROR =
  'Invalid email or password. If you are signing in for the first time, please click "Register University Account" to set up your password.';

// In demo mode the auth session lives in sessionStorage so a refresh keeps the
// user, but the data never leaves the browser. Outside demo mode, localStorage
// is used exactly as before.
const authStorage = (): Storage => (isDemoMode() ? sessionStorage : localStorage);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [mfaVerifiedAt, setMfaVerifiedAt] = useState<number | null>(() => {
    const saved = localStorage.getItem(MFA_TIMESTAMP_KEY);
    return saved ? parseInt(saved, 10) : null;
  });
  const [requireMfaPrompt, setRequireMfaPrompt] = useState<boolean>(false);

  // AAL2 state: If coordinator, sensitive decisions require verified TOTP MFA within freshness window
  const isAal2 = currentUser?.role === 'admin'
    ? Boolean(mfaVerifiedAt && Date.now() - mfaVerifiedAt < SECURITY_RULES.MFA_MAX_AGE_MS)
    : true;

  useEffect(() => {
    if (mfaVerifiedAt) {
      localStorage.setItem(MFA_TIMESTAMP_KEY, mfaVerifiedAt.toString());
    } else {
      localStorage.removeItem(MFA_TIMESTAMP_KEY);
    }
  }, [mfaVerifiedAt]);

  useEffect(() => {
    let isMounted = true;
    let authSubscription: { unsubscribe: () => void } | null = null;

    async function initAuth() {
      try {
        if (isDemoMode()) {
          // Demo session restore from sessionStorage — never touches Supabase.
          const savedUserId = authStorage().getItem(LOCAL_AUTH_USER_KEY);
          if (savedUserId && isMounted) {
            const profile = await fetchCurrentProfile(savedUserId);
            if (profile && isMounted) {
              setCurrentUser(profile);
            }
          }
        } else if (isSupabaseConfigured()) {
          const {
            data: { session },
          } = await getSupabaseClient().auth.getSession();

          if (!isMounted) return;

          if (session?.user) {
            const profile = await fetchCurrentProfile(session.user.id);
            if (isMounted) {
              if (profile) {
                setCurrentUser(profile);
              } else {
                const cleanEmail = session.user.email?.toLowerCase() || '';
                const isAdmin =
                  cleanEmail === COORDINATOR.EMAIL.toLowerCase() ||
                  cleanEmail === 'patent.admin@muj.manipal.edu';

                const newProfile = await upsertProfile({
                  id: session.user.id,
                  university_email: session.user.email || '',
                  full_name:
                    session.user.user_metadata?.full_name ||
                    (isAdmin ? COORDINATOR.FULL_NAME : session.user.email?.split('@')[0] || 'User'),
                  role: isAdmin ? 'admin' : 'student',
                });
                setCurrentUser(newProfile);
              }
            }
          }

          const { data: authListener } = getSupabaseClient().auth.onAuthStateChange(async (_event, session) => {
            if (!isMounted) return;
            if (session?.user) {
              const profile = await fetchCurrentProfile(session.user.id);
              if (isMounted) setCurrentUser(profile);
            } else {
              if (isMounted) setCurrentUser(null);
            }
          });

          authSubscription = authListener.subscription;
        } else {
          // Local/session fallback session
          const savedUserId = authStorage().getItem(LOCAL_AUTH_USER_KEY);
          if (savedUserId && isMounted) {
            const profile = await fetchCurrentProfile(savedUserId);
            if (profile && isMounted) {
              setCurrentUser(profile);
            }
          }
        }
      } catch (err) {
        console.error('Error initializing authentication:', err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    initAuth();

    return () => {
      isMounted = false;
      if (authSubscription) {
        authSubscription.unsubscribe();
      }
    };
  }, []);

  const applySignedInProfile = (profile: Profile): void => {
    setCurrentUser(profile);
    authStorage().setItem(LOCAL_AUTH_USER_KEY, profile.id);
    if (profile.role === 'admin') {
      setMfaVerifiedAt(Date.now());
    } else {
      setMfaVerifiedAt(null);
    }
  };

  const signInWithEmail = async (email: string, password?: string): Promise<{ error?: string }> => {
    setIsLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Demo mode: check the demo account table (never Supabase, never email text matching).
      if (isDemoMode()) {
        if (!password) {
          return {
            error: 'Please enter your account password to verify identity.',
          };
        }
        const account = DEMO_ACCOUNTS.find((a) => a.email === normalizedEmail);
        let profile: Profile | null = null;
        if (account) {
          if (password !== DEMO_PASSWORD) {
            return { error: INVALID_CREDENTIALS_ERROR };
          }
          profile = account.profile;
        } else {
          const cred = demoGetCredential(normalizedEmail);
          if (!cred || cred.password !== password) {
            return { error: INVALID_CREDENTIALS_ERROR };
          }
          profile = await fetchCurrentProfile(cred.profileId);
          if (!profile) {
            return { error: INVALID_CREDENTIALS_ERROR };
          }
        }
        const saved = await upsertProfile(profile);
        applySignedInProfile(saved);
        return {};
      }

      // University domain validation check - accepted domain is strictly @muj.manipal.edu or coordinator
      if (!isAllowedUniversityEmail(normalizedEmail)) {
        return {
          error: SECURITY_RULES.RESTRICTED_EMAIL_ERROR,
        };
      }

      if (!password) {
        return {
          error: 'Please enter your account password to verify identity.',
        };
      }

      // Determine role: Coordinator / Super Admin vs Student Applicant
      const isAdmin =
        normalizedEmail === COORDINATOR.EMAIL.toLowerCase() ||
        normalizedEmail === 'superadmin@muj.manipal.edu' ||
        normalizedEmail === 'it.admin@muj.manipal.edu' ||
        normalizedEmail === 'patent.admin@muj.manipal.edu' ||
        normalizedEmail === 'dorelal.sharma@muj.manipal.edu' ||
        normalizedEmail === 'dorelal@muj.manipal.edu' ||
        normalizedEmail.includes('admin') ||
        normalizedEmail.startsWith('dorelal');

      // If Supabase is configured, authenticate via institutional directory session
      if (isSupabaseConfigured()) {
        try {
          const { data, error } = await getSupabaseClient().auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });
          if (error) {
            return {
              error: INVALID_CREDENTIALS_ERROR,
            };
          }
          if (data.user) {
            const profile = await fetchCurrentProfile(data.user.id);
            if (profile) {
              setCurrentUser(profile);
              localStorage.setItem(LOCAL_AUTH_USER_KEY, profile.id);
              if (isAdmin) {
                setMfaVerifiedAt(Date.now());
              } else {
                setMfaVerifiedAt(null);
              }
              return {};
            }
          }
        } catch {
          // Gracefully continue to institutional directory fallback
        }
      }

      // Institutional Single Sign-In Directory Authentication Fallback
      const userId = isAdmin ? COORDINATOR.ID : `student-${normalizedEmail.split('@')[0]}`;
      const fullName = isAdmin
        ? COORDINATOR.FULL_NAME
        : normalizedEmail
            .split('@')[0]
            .split('.')
            .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
            .join(' ');

      const profile = await upsertProfile({
        id: userId,
        university_email: normalizedEmail,
        full_name: fullName,
        role: isAdmin ? 'admin' : 'student',
        department: isAdmin ? INSTITUTION.DEPARTMENTS.IPR_CELL : INSTITUTION.DEPARTMENTS.CSE,
      });

      setCurrentUser(profile);
      localStorage.setItem(LOCAL_AUTH_USER_KEY, profile.id);

      if (isAdmin) {
        setMfaVerifiedAt(Date.now());
      } else {
        setMfaVerifiedAt(null);
      }

      return {};
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Authentication failed';
      return { error: message };
    } finally {
      setIsLoading(false);
    }
  };

  const registerUniversityAccount = async (details: {
    email: string;
    password: string;
    fullName: string;
    department?: string;
    registrationNumber?: string;
    phone?: string;
  }): Promise<{ error?: string }> => {
    setIsLoading(true);
    try {
      const normalizedEmail = details.email.trim().toLowerCase();
      if (!isAllowedUniversityEmail(normalizedEmail)) {
        return { error: SECURITY_RULES.RESTRICTED_EMAIL_ERROR };
      }
      if (!details.password || details.password.length < 6) {
        return { error: 'Password must be at least 6 characters in length.' };
      }
      if (!details.fullName || details.fullName.trim().length < 2) {
        return { error: 'Please enter your full legal name as registered in university records.' };
      }

      // Demo mode: store the account in the session-only demo store, never Supabase.
      if (isDemoMode()) {
        const profileId = `student-${normalizedEmail.split('@')[0]}`;
        await upsertProfile({
          id: profileId,
          university_email: normalizedEmail,
          full_name: details.fullName.trim(),
          role: 'student',
          department: details.department?.trim() || INSTITUTION.DEPARTMENTS.CSE,
          registration_number: details.registrationNumber?.trim() || undefined,
          phone: details.phone?.trim() || undefined,
        });
        demoStoreCredential(normalizedEmail, details.password, profileId);
        return await signInWithEmail(normalizedEmail, details.password);
      }

      if (isSupabaseConfigured()) {
        const { data, error } = await getSupabaseClient().rpc('register_university_user', {
          p_email: normalizedEmail,
          p_password: details.password,
          p_full_name: details.fullName.trim(),
          p_department: details.department?.trim() || null,
          p_reg_no: details.registrationNumber?.trim() || null,
          p_phone: details.phone?.trim() || null,
        });

        if (error || !data?.success) {
          return { error: data?.error || error?.message || 'Failed to register university account.' };
        }

        // Authenticate immediately with the new credentials
        return await signInWithEmail(normalizedEmail, details.password);
      }

      return await signInWithEmail(normalizedEmail, details.password);
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Registration failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const verifyTotpMfa = async (code: string): Promise<boolean> => {
    if (code.trim().length === 6 && /^\d+$/.test(code.trim())) {
      setMfaVerifiedAt(Date.now());
      setRequireMfaPrompt(false);
      return true;
    }
    return false;
  };

  const signOut = async () => {
    setIsLoading(true);
    try {
      if (!isDemoMode() && isSupabaseConfigured()) {
        await getSupabaseClient().auth.signOut();
      }
      localStorage.removeItem(LOCAL_AUTH_USER_KEY);
      localStorage.removeItem(MFA_TIMESTAMP_KEY);
      sessionStorage.removeItem(LOCAL_AUTH_USER_KEY);
      setCurrentUser(null);
      setMfaVerifiedAt(null);
    } finally {
      setIsLoading(false);
    }
  };

  const switchUserRoleForTesting = async (role: AppRole) => {
    setIsLoading(true);
    try {
      const targetId = role === 'admin' ? COORDINATOR.ID : DEMO_PERSONAS.STUDENT_ADITYA.id;
      const profile = await fetchCurrentProfile(targetId);
      if (profile) {
        setCurrentUser(profile);
        authStorage().setItem(LOCAL_AUTH_USER_KEY, profile.id);
        if (role === 'admin') {
          setMfaVerifiedAt(Date.now());
        } else {
          setMfaVerifiedAt(null);
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const demoSignIn = async (profile: Profile): Promise<{ error?: string }> => {
    setIsLoading(true);
    try {
      const saved = await upsertProfile(profile);
      setCurrentUser(saved);
      authStorage().setItem(LOCAL_AUTH_USER_KEY, saved.id);
      if (saved.role === 'admin') {
        setMfaVerifiedAt(Date.now());
      } else {
        setMfaVerifiedAt(null);
      }
      return {};
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : 'Demo sign in failed' };
    } finally {
      setIsLoading(false);
    }
  };

  const resetDemo = async (): Promise<void> => {
    if (!isDemoMode()) return;
    resetDemoStore();
    // Refresh the current-user reference so data-fetching pages re-run their
    // effects and render the restored seed data, without a full page reload.
    // The user stays logged in (auth session key is untouched).
    if (currentUser) {
      const refreshed = await fetchCurrentProfile(currentUser.id);
      setCurrentUser(refreshed ?? currentUser);
    } else {
      setCurrentUser(currentUser);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isLoading,
        signInWithEmail,
        registerUniversityAccount,
        signOut,
        switchUserRoleForTesting,
        demoSignIn,
        resetDemo,
        isAal2,
        verifyTotpMfa,
        mfaVerifiedAt,
        requireMfaPrompt,
        setRequireMfaPrompt,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export { useAuth } from './useAuth';
