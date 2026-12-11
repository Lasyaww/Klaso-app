import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, CheckCircle2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';
import api from '../services/api';

export const SetPasswordPage = () => {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    api.post('/auth/set-initial-password', { new_password: newPassword })
      .then((res) => {
        const updatedUser = res.user || { ...user, must_change_password: false };
        setUser(updatedUser);
        localStorage.setItem('klaso_user', JSON.stringify(updatedUser));
        navigate('/dashboard', { replace: true });
      })
      .catch((err) => {
        setError(err.message || 'Failed to update password.');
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
      <div className="card" style={{ width: '100%', maxWidth: '440px', padding: '34px 30px', backgroundColor: '#ffffff', borderRadius: 'var(--radius-xl)' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <Logo size="large" showTagline={true} />
        </div>

        <h2 style={{ fontSize: '1.3rem', fontWeight: 800, textAlign: 'center', color: 'var(--text-main)' }}>
          Set New Password
        </h2>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center', margin: '6px 0 20px' }}>
          Hi <strong>{user?.full_name || 'User'}</strong>, please replace your temporary password before continuing to Klaso.
        </p>

        {error && (
          <div style={{ background: 'var(--pastel-rose-bg)', border: '1px solid var(--pastel-rose-border)', color: 'var(--pastel-rose-text)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>New Password (minimum 8 characters)</label>
            <input
              type="password"
              className="form-control"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              required
            />
          </div>

          <div className="form-group">
            <label>Confirm New Password</label>
            <input
              type="password"
              className="form-control"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: '8px', padding: '12px' }}>
            <KeyRound size={16} /> {loading ? 'Saving...' : 'Save New Password'}
          </button>
        </form>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => { logout(); navigate('/login'); }}
          style={{ width: '100%', marginTop: '12px' }}
        >
          <LogOut size={15} /> Sign Out
        </button>
      </div>
    </div>
  );
};
