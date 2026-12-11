import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Logo';
import { UserCheck, GraduationCap, ShieldAlert, LogIn, ArrowRight, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

const DEMO_CREDENTIALS = {
  student: { email: 'student@klaso.edu', regNo: 'STU101', password: 'Student@123' },
  faculty: { email: 'faculty@klaso.edu', regNo: 'FAC101', password: 'Faculty@123' },
  admin: { email: 'admin@klaso.edu', regNo: '', password: 'Admin@123' }
};

export const Login = () => {
  const { loginUser } = useAuth();
  const navigate = useNavigate();
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';

  const [role, setRole] = useState('student'); // 'student', 'faculty', 'admin'
  const [email, setEmail] = useState(isDemoMode ? DEMO_CREDENTIALS.student.email : '');
  const [regNo, setRegNo] = useState(isDemoMode ? DEMO_CREDENTIALS.student.regNo : '');
  const [password, setPassword] = useState(isDemoMode ? DEMO_CREDENTIALS.student.password : '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRoleSwitch = (newRole) => {
    setRole(newRole);
    setError('');
    if (isDemoMode) {
      const creds = DEMO_CREDENTIALS[newRole];
      setEmail(creds.email);
      setRegNo(creds.regNo);
      setPassword(creds.password);
    } else {
      setEmail('');
      setRegNo('');
      setPassword('');
    }
  };

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password || (role !== 'admin' && !regNo.trim())) {
      setError('Please enter your email, ID/registration number (for Student/Faculty), and password.');
      return;
    }
    setLoading(true);

    api.post('/auth/login', {
      email: email.trim(),
      password,
      role,
      reg_no: role !== 'admin' ? regNo.trim() : undefined
    })
      .then((data) => {
        loginUser(data);
        navigate('/dashboard');
      })
      .catch((err) => {
        setError(err.message || 'Login failed. Please verify your credentials.');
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
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <Logo size="large" showTagline={true} />
        </div>

        {/* Role Selector Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: '6px',
            backgroundColor: 'var(--bg-subtle)',
            padding: '5px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '22px',
            border: '1px solid var(--border-light)'
          }}
        >
          <button
            type="button"
            onClick={() => handleRoleSwitch('student')}
            style={{
              padding: '9px 6px',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              backgroundColor: role === 'student' ? 'var(--pastel-lavender-bg)' : 'transparent',
              color: role === 'student' ? 'var(--pastel-lavender-text)' : 'var(--text-muted)',
              border: role === 'student' ? '1px solid var(--pastel-lavender-border)' : '1px solid transparent',
              transition: 'all 0.16s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <GraduationCap size={15} /> Student
          </button>

          <button
            type="button"
            onClick={() => handleRoleSwitch('faculty')}
            style={{
              padding: '9px 6px',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              backgroundColor: role === 'faculty' ? 'var(--pastel-peach-bg)' : 'transparent',
              color: role === 'faculty' ? 'var(--pastel-peach-text)' : 'var(--text-muted)',
              border: role === 'faculty' ? '1px solid var(--pastel-peach-border)' : '1px solid transparent',
              transition: 'all 0.16s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <UserCheck size={15} /> Faculty
          </button>

          <button
            type="button"
            onClick={() => handleRoleSwitch('admin')}
            style={{
              padding: '9px 6px',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              backgroundColor: role === 'admin' ? 'var(--pastel-rose-bg)' : 'transparent',
              color: role === 'admin' ? 'var(--pastel-rose-text)' : 'var(--text-muted)',
              border: role === 'admin' ? '1px solid var(--pastel-rose-border)' : '1px solid transparent',
              transition: 'all 0.16s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px'
            }}
          >
            <ShieldAlert size={15} /> Admin
          </button>
        </div>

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

        <form onSubmit={handleLogin} noValidate>
          <div className="form-group">
            <label>College Email Address</label>
            <input
              type="email"
              className="form-control"
              placeholder={role === 'student' ? 'Enter student email' : role === 'faculty' ? 'Enter faculty email' : 'Enter admin email (e.g. admin@klaso.edu)'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {role !== 'admin' && (
            <div className="form-group">
              <label>
                {role === 'student' ? 'Registration Number' : 'Faculty / Employee ID'}
              </label>
              <input
                type="text"
                className="form-control"
                placeholder={role === 'student' ? 'Enter registration number' : 'Enter faculty ID'}
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>Password</label>
              <Link to="/forgot-password" style={{ fontSize: '0.78rem', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
                Forgot Password?
              </Link>
            </div>
            <input
              type="password"
              className="form-control"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{ width: '100%', marginTop: '12px', padding: '12px', fontSize: '0.92rem' }}
          >
            {loading ? 'Authenticating...' : `Sign in as ${role.charAt(0).toUpperCase() + role.slice(1)}`} <ArrowRight size={16} />
          </button>
        </form>

        <div style={{ margin: '20px 0', textAlign: 'center', position: 'relative' }}>
          <div style={{ borderBottom: '1px solid var(--border-light)', position: 'absolute', top: '50%', width: '100%' }}></div>
          <span style={{ backgroundColor: '#ffffff', padding: '0 12px', position: 'relative', fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 600 }}>
            COLLEGE CREDENTIALS
          </span>
        </div>

        <button
          type="button"
          onClick={() => alert("Google SSO: Pre-authenticated with College G-Suite Domain @klaso.edu")}
          style={{
            width: '100%',
            padding: '10px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-light)',
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-main)',
            fontWeight: 600,
            fontSize: '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px'
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          Continue with College Google Account
        </button>
      </div>
    </div>
  );
};
