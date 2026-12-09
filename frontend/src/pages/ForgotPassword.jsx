import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { KeyRound, ArrowRight, CheckCircle2, ArrowLeft } from 'lucide-react';
import api from '../services/api';

export const ForgotPassword = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [regNo, setRegNo] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleResetPassword = (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    api.post('/auth/forgot-password', {
      email,
      reg_no: regNo,
      new_password: newPassword
    })
      .then((res) => {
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
          Reset Password
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '22px' }}>
          Verify your registered email and registration number to set a new password.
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

        <form onSubmit={handleResetPassword}>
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
              placeholder="e.g. 22ABC123 or FAC001"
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

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{ width: '100%', marginTop: '12px', padding: '12px', fontSize: '0.92rem' }}
          >
            {loading ? 'Resetting Password...' : 'Reset Password'} <ArrowRight size={16} />
          </button>
        </form>

        <div style={{ marginTop: '22px', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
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
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
