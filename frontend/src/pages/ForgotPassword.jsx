import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { ArrowRight, CheckCircle2, ArrowLeft, Mail } from 'lucide-react';
import api from '../services/api';

export const ForgotPassword = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const resetToken = (searchParams.get('token') || '').trim();

  const [mode, setMode] = useState(resetToken ? 'token' : 'email'); // 'email' | 'token' | 'regno'
  const [email, setEmail] = useState('');
  const [regNo, setRegNo] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestEmailLink = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    api.post('/auth/forgot-password-email', { email })
      .then((res) => {
        setSuccess(res.message || 'If an account exists for this email, a password reset link (valid for 30 minutes) has been sent.');
      })
      .catch((err) => {
        setError(err.message || 'Could not send reset email.');
      })
      .finally(() => setLoading(false));
  };

  const handleResetWithToken = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    api.post('/auth/reset-password-token', {
      token: resetToken,
      new_password: newPassword
    })
      .then((res) => {
        setSuccess(res.message || 'Password updated successfully! Redirecting to login...');
        setTimeout(() => navigate('/login'), 1800);
      })
      .catch((err) => {
        setError(err.message || 'Reset link is invalid or expired.');
      })
      .finally(() => setLoading(false));
  };

  const handleLegacyResetPassword = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    api.post('/auth/forgot-password', {
      email,
      reg_no: regNo,
      new_password: newPassword
    })
      .then(() => {
        setSuccess('Password updated successfully! Redirecting to login...');
        setTimeout(() => navigate('/login'), 2000);
      })
      .catch((err) => {
        setError(err.message || 'Password reset failed. Verify your email and registration number.');
      })
      .finally(() => setLoading(false));
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--bg-canvas)',
        background: 'radial-gradient(circle at 10% 20%, #f5f3ff 0%, #faf9f6 50%, #e0f2fe 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px'
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '440px',
          padding: '36px 32px',
          backgroundColor: '#ffffff',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-light)',
          boxShadow: 'var(--shadow-card)'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <Logo size="large" showTagline={true} />
        </div>

        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '6px', textAlign: 'center', color: 'var(--text-main)' }}>
          {mode === 'token' ? 'Set New Password' : 'Reset Password'}
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '22px' }}>
          {mode === 'token'
            ? 'Enter your new password below. This reset link is single-use and valid for 30 minutes.'
            : mode === 'email'
            ? 'Enter your college email address to receive a password reset link (expires in 30 minutes).'
            : 'Verify your registered email and registration number to set a new password.'}
        </p>

        {error && (
          <div
            style={{
              backgroundColor: 'var(--pastel-rose-bg)',
              border: '1px solid var(--pastel-rose-border)',
              borderRadius: 'var(--radius-md)',
              padding: '12px',
              color: 'var(--pastel-rose-text)',
              fontSize: '0.85rem',
              marginBottom: '18px'
            }}
          >
            {error}
          </div>
        )}

        {success && (
          <div
            style={{
              backgroundColor: 'var(--pastel-mint-bg)',
              border: '1px solid var(--pastel-mint-border)',
              borderRadius: 'var(--radius-md)',
              padding: '12px',
              color: 'var(--pastel-mint-text)',
              fontSize: '0.85rem',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <CheckCircle2 size={18} color="var(--pastel-mint-accent)" /> {success}
          </div>
        )}

        {mode === 'token' && (
          <form onSubmit={handleResetWithToken}>
            <div className="form-group">
              <label>New Password (minimum 8 characters)</label>
              <input
                type="password"
                className="form-control"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Confirm New Password</label>
              <input
                type="password"
                className="form-control"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: '12px', padding: '12px' }}>
              {loading ? 'Updating Password...' : 'Save New Password'} <ArrowRight size={16} />
            </button>
          </form>
        )}

        {mode === 'email' && (
          <form onSubmit={handleRequestEmailLink}>
            <div className="form-group">
              <label>College Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="user@klaso.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: '12px', padding: '12px' }}>
              <Mail size={16} /> {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        {mode === 'regno' && (
          <form onSubmit={handleLegacyResetPassword}>
            <div className="form-group">
              <label>College Email</label>
              <input
                type="email"
                className="form-control"
                placeholder="user@klaso.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Registration Number / Faculty ID</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. STU101 or FAC101"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>New Password</label>
              <input
                type="password"
                className="form-control"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: '12px', padding: '12px' }}>
              {loading ? 'Resetting Password...' : 'Reset Password'} <ArrowRight size={16} />
            </button>
          </form>
        )}

        {mode !== 'token' && (
          <div style={{ marginTop: '14px', textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => { setError(''); setSuccess(''); setMode(mode === 'email' ? 'regno' : 'email'); }}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline' }}
            >
              {mode === 'email' ? 'Or verify using Registration / Faculty ID' : 'Use Email Reset Link instead'}
            </button>
          </div>
        )}

        <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          <Link
            to="/login"
            style={{
              color: 'var(--primary)',
              fontWeight: 600,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <ArrowLeft size={15} /> Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
};
