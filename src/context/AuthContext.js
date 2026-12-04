import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { applyTheme } from '../lib/theme';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoading(false);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }, []);

  const signUp = useCallback(async (name, email, password) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
        emailRedirectTo: `${window.location.origin}/app`,
      },
    });
    if (error) throw error;
    return data;
  }, []);

  const resendConfirmation = useCallback(async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${window.location.origin}/app` },
    });
    if (error) throw error;
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const updateProfile = useCallback(async (fields) => {
    const { data, error } = await supabase.auth.updateUser(fields);
    if (error) throw error;
    if (data.user) setSession((s) => (s ? { ...s, user: data.user } : s));
    return data;
  }, []);

  const user = session?.user ?? null;
  const displayName = user?.user_metadata?.full_name?.trim() || user?.email?.split('@')[0] || '';
  const themePref = user?.user_metadata?.theme || 'system';

  // Theme preference is stored on the account, so it follows the user to every device.
  useEffect(() => {
    applyTheme(themePref);
  }, [themePref]);

  const value = useMemo(
    () => ({
      session,
      user,
      displayName,
      loading,
      signIn,
      signUp,
      resendConfirmation,
      requestPasswordReset,
      signOut,
      updateProfile,
    }),
    [
      session,
      user,
      displayName,
      loading,
      signIn,
      signUp,
      resendConfirmation,
      requestPasswordReset,
      signOut,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
