import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import toast from 'react-hot-toast';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { friendlyAuthError } from '../lib/authErrors';

/**
 * Opened from the password-reset email. Supabase signs the person in from the
 * link (a short "recovery" session); here they choose the new password.
 */
export default function ResetPassword() {
  const { user, loading, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  if (loading) return <Spinner fullscreen />;

  if (!user) {
    return (
      <AuthLayout
        title="Link not valid"
        subtitle="This reset link has expired or was already used."
        footer={
          <>
            Remembered it? <Link to="/login">Back to sign in</Link>
          </>
        }
      >
        <Helmet>
          <title>Reset password · Vrinzu</title>
        </Helmet>
        <Link to="/forgot-password" className="btn btn-primary btn-block btn-lg auth-gap">
          Send me a new link
        </Link>
      </AuthLayout>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    if (password.length < 6) return toast.error('Password must be at least 6 characters');
    if (password !== confirm) return toast.error('Passwords do not match');
    setSaving(true);
    try {
      await updateProfile({ password });
      toast.success('Password updated. Welcome back!');
      navigate('/app', { replace: true });
    } catch (err) {
      toast.error(friendlyAuthError(err), { duration: 6000 });
      setSaving(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle={`For ${user.email}`} footer={null}>
      <Helmet>
        <title>New password · Vrinzu</title>
      </Helmet>
      <form className="auth-form" onSubmit={save} noValidate>
        <label className="field">
          <span className="field-label">New password</span>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            autoComplete="new-password"
          />
        </label>
        <label className="field">
          <span className="field-label">Confirm new password</span>
          <PasswordInput
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type it again"
            autoComplete="new-password"
          />
        </label>
        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={saving}>
          {saving ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </AuthLayout>
  );
}
