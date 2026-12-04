import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { isSupabaseConfigured } from './lib/supabase';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import AppLayout from './components/AppLayout';
import SetupNotice from './components/SetupNotice';
import Landing from './pages/Landing';
import Welcome from './pages/Welcome';
import Install from './pages/Install';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Home from './pages/Home';
import Journals from './pages/Journals';
import JournalDetail from './pages/JournalDetail';
import EntryEditor from './pages/EntryEditor';
import Search from './pages/Search';
import Calendar from './pages/Calendar';
import Insights from './pages/Insights';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';
import useMediaQuery from './lib/useMediaQuery';
import { initialLinkError, initialRecovery } from './lib/linkError';
import { supabase } from './lib/supabase';

const toastOptions = {
  duration: 3500,
  style: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.95rem',
    color: 'var(--text-primary)',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-lg)',
  },
};

// After a failed email link, explain instead of a silent redirect: an expired
// password-reset link goes to "Forgot password", any other link to sign in.
// A working reset link always lands on "Choose a new password", even if
// Supabase sent the person to the home page instead of /reset-password.
function LinkErrorRedirect() {
  const navigate = useNavigate();
  const handled = useRef(false);

  // Only once, for the address the app was opened with.
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    if (initialLinkError) {
      const wasReset = window.location.pathname.startsWith('/reset-password');
      navigate(wasReset ? '/forgot-password' : '/login', {
        replace: true,
        state: { linkError: initialLinkError.code },
      });
    } else if (initialRecovery && !window.location.pathname.startsWith('/reset-password')) {
      navigate('/reset-password', { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && !window.location.pathname.startsWith('/reset-password')) {
        navigate('/reset-password', { replace: true });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);
  return null;
}

// Phones open on the welcome slides when signed out, and on the app when signed in.
function PhoneStart() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/app" replace /> : <Welcome />;
}

// Phones: toasts sit at the bottom, above the tab bar, where Undo is in thumb reach.
const phoneToastOffset = { bottom: 'calc(var(--bottom-nav-height) + 16px + var(--safe-bottom))' };

export default function App() {
  const isPhone = useMediaQuery('(max-width: 768px)');
  if (!isSupabaseConfigured) return <SetupNotice />;

  return (
    <AuthProvider>
      <Toaster
        position={isPhone ? 'bottom-center' : 'top-center'}
        containerStyle={isPhone ? phoneToastOffset : undefined}
        toastOptions={toastOptions}
      />
      <LinkErrorRedirect />
      <Routes>
        <Route path="/" element={isPhone ? <PhoneStart /> : <Landing />} />
        <Route path="/install" element={<Install />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<PublicOnlyRoute />}>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/signup" element={<Signup />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Home />} />
            <Route path="journals" element={<Journals />} />
            <Route path="journals/:journalId" element={<JournalDetail />}>
              <Route path="entries/:entryId" element={null} />
            </Route>
            <Route path="entries/:entryId" element={<EntryEditor />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="insights" element={<Insights />} />
            <Route path="search" element={<Search />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AuthProvider>
  );
}
