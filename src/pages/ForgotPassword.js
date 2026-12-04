import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import toast from 'react-hot-toast';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../context/AuthContext';
import { cooldownLeft, friendlyAuthError, isRateLimited, retryAfterSeconds, startCooldown } from '../lib/authErrors';

/** "Forgot password?": emails a link that opens /reset-password. */
export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email ?? '');
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const [left, setLeft] = useState(() => cooldownLeft(email));
  const expired = Boolean(location.state?.linkError);

  useEffect(() => {
    setLeft(cooldownLeft(email));
  }, [email]);

  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setInterval(() => setLeft(cooldownLeft(email)), 1000);
    return () => clearInterval(t);
  }, [left, email]);

  const send = async (e) => {
    e?.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      toast.error('Please enter the email you signed up with');
      return;
    }
    setSending(true);
    try {
      await requestPasswordReset(address);
      startCooldown(address);
      setLeft(cooldownLeft(address));
      setSentTo(address);
    } catch (err) {
      if (isRateLimited(err)) {
        startCooldown(address, retryAfterSeconds(err) ?? 5 * 60);
        setLeft(cooldownLeft(address));
      }
      toast.error(friendlyAuthError(err), { duration: 6000 });
    }
    setSending(false);
  };

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="No worries. We’ll email you a link to choose a new one."
      footer={
        <>
          Remembered it? <Link to="/login">Back to sign in</Link>
        </>
      }
    >
      <Helmet>
        <title>Reset password · Vrinzu</title>
      </Helmet>

      {expired && !sentTo && (
        <div className="auth-notice" role="status">
          <span className="auth-notice-icon">
            <MailCheck size={20} />
          </span>
          <div className="auth-notice-body">
            <p className="auth-notice-title">That reset link has expired</p>
            <p>Links work once and only the newest one counts. Request a fresh one below.</p>
          </div>
        </div>
      )}

      {sentTo ? (
        <div className="auth-notice" role="status">
          <span className="auth-notice-icon">
            <MailCheck size={20} />
          </span>
          <div className="auth-notice-body">
            <p className="auth-notice-title">Check your inbox</p>
            <p>
              If <strong>{sentTo}</strong> has a Vrinzu account, a reset link is on its way. Open it on this phone to
              choose a new password. It can take a minute; check spam too.
            </p>
            <button type="button" className="btn btn-outline btn-sm" onClick={send} disabled={sending || left > 0}>
              {sending ? 'Sending…' : left > 0 ? `Send again in ${left}s` : 'Send it again'}
            </button>
          </div>
        </div>
      ) : (
        <form className="auth-form" onSubmit={send} noValidate>
          <label className="field">
            <span className="field-label">Email</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              autoFocus
              required
            />
          </label>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={sending || left > 0}>
            {sending ? 'Sending…' : left > 0 ? `Wait ${left}s` : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
