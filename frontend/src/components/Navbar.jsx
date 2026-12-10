import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';
import { StudentAvatar } from './StudentAvatar';
import { Bell, Search, LogOut, User, AlertTriangle, BookOpen, Mail, Hash, Building2, ChevronDown, BarChart3 } from 'lucide-react';
import api from '../services/api';

export const Navbar = ({ onSearch }) => {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const profileRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    if (user) {
      api.get('/notifications')
        .then((res) => setNotifications(res || []))
        .catch(() => {});
    }
  }, [user?.id]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifs(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        setShowNotifs(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const toggleProfileMenu = () => {
    const nextOpen = !showProfileMenu;
    setShowProfileMenu(nextOpen);
    setShowNotifs(false);
    if (nextOpen) {
      api.get('/auth/me')
        .then((fresh) => {
          if (fresh) {
            setUser(fresh);
            localStorage.setItem('klaso_user', JSON.stringify(fresh));
          }
        })
        .catch(() => {});
    }
  };

  const handleLogout = () => {
    setShowProfileMenu(false);
    logout();
    navigate('/login');
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    if (onSearch) onSearch(e.target.value);
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const markAllRead = (id) => {
    api.put(`/notifications/${id}/read`).then(() => {
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    }).catch(() => {});
  };

  const getRoleBadgeStyle = (role) => {
    if (role === 'admin') {
      return { bg: 'var(--pastel-rose-bg)', text: 'var(--pastel-rose-text)', border: 'var(--pastel-rose-border)' };
    }
    if (role === 'faculty') {
      return { bg: 'var(--pastel-peach-bg)', text: 'var(--pastel-peach-text)', border: 'var(--pastel-peach-border)' };
    }
    return { bg: 'var(--pastel-lavender-bg)', text: 'var(--pastel-lavender-text)', border: 'var(--pastel-lavender-border)' };
  };

  const roleStyle = getRoleBadgeStyle(user?.role);

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        height: '60px',
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(255, 255, 255, 0.92)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid var(--border-light)',
        boxShadow: 'var(--shadow-subtle)'
      }}
    >
      {/* Brand Logo & Role Pill */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <Logo size="small" />
        <span
          className="badge"
          style={{
            backgroundColor: roleStyle.bg,
            color: roleStyle.text,
            border: `1px solid ${roleStyle.border}`,
            textTransform: 'uppercase',
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.04em',
            padding: '2px 8px'
          }}
        >
          {user?.role || 'Student'}
        </span>
      </div>

      {/* Modern Soft Pill Search (Desktop only) */}
      <div className="desktop-only" style={{ position: 'relative', width: '320px', display: 'flex', alignItems: 'center' }}>
        <Search size={16} style={{ position: 'absolute', left: '14px', color: '#94a3b8' }} />
        <input
          type="text"
          placeholder="Search subjects, notes, timetable..."
          value={searchQuery}
          onChange={handleSearchChange}
          style={{
            width: '100%',
            padding: '7px 14px 7px 38px',
            fontSize: '0.85rem',
            borderRadius: 'var(--radius-full)',
            border: '1px solid var(--border-light)',
            backgroundColor: 'var(--bg-subtle)',
            outline: 'none',
            color: 'var(--text-main)',
            transition: 'all 0.16s ease'
          }}
          onFocus={(e) => {
            e.target.style.backgroundColor = '#ffffff';
            e.target.style.borderColor = 'var(--primary)';
            e.target.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.1)';
          }}
          onBlur={(e) => {
            e.target.style.backgroundColor = 'var(--bg-subtle)';
            e.target.style.borderColor = 'var(--border-light)';
            e.target.style.boxShadow = 'none';
          }}
        />
      </div>

      {/* Notifications & Profile Chip */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Notifications Icon Button */}
        <div style={{ position: 'relative' }} ref={notifRef}>
          <button
            onClick={() => {
              setShowNotifs(!showNotifs);
              setShowProfileMenu(false);
            }}
            title="Notifications"
            style={{
              backgroundColor: showNotifs ? 'var(--pastel-lavender-bg)' : 'var(--bg-subtle)',
              border: '1px solid var(--border-light)',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: showNotifs ? 'var(--pastel-lavender-text)' : 'var(--text-main)',
              position: 'relative',
              transition: 'all 0.16s ease'
            }}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '-2px',
                  right: '-2px',
                  backgroundColor: 'var(--danger)',
                  color: 'white',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  borderRadius: '10px',
                  padding: '1px 5px',
                  border: '2px solid white'
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifs && (
            <div
              className="card"
              style={{
                position: 'absolute',
                right: 0,
                top: '46px',
                width: '320px',
                maxHeight: '380px',
                overflowY: 'auto',
                zIndex: 200,
                padding: '14px',
                boxShadow: 'var(--shadow-pop)',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-lg)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>Notifications</h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{notifications.length} updates</span>
              </div>

              {notifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-light)', fontSize: '0.85rem' }}>
                  No new notifications. You're all caught up! ✨
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => markAllRead(n.id)}
                      style={{
                        padding: '10px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: n.is_read ? 'var(--bg-subtle)' : 'var(--pastel-blue-bg)',
                        border: n.is_read ? '1px solid var(--border-light)' : '1px solid var(--pastel-blue-border)',
                        cursor: 'pointer',
                        transition: 'background-color 0.15s ease'
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: '0.82rem', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
                        {n.type === 'attendance_warning' ? (
                          <AlertTriangle size={13} color="var(--warning)" />
                        ) : (
                          <BookOpen size={13} color="var(--primary)" />
                        )}
                        <span>{n.title}</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                        {n.message}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Profile Icon Trigger & Dropdown Menu */}
        <div style={{ position: 'relative' }} ref={profileRef}>
          <button
            type="button"
            onClick={toggleProfileMenu}
            aria-label="Open profile menu"
            aria-expanded={showProfileMenu}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              backgroundColor: showProfileMenu ? 'var(--pastel-lavender-bg)' : 'var(--bg-subtle)',
              padding: '4px 10px 4px 4px',
              borderRadius: 'var(--radius-full)',
              border: `1px solid ${showProfileMenu ? 'var(--pastel-lavender-border)' : 'var(--border-light)'}`,
              cursor: 'pointer',
              transition: 'all 0.16s ease'
            }}
          >
            <StudentAvatar
              name={user?.full_name || 'User'}
              profilePic={user?.profile_pic}
              studentId={user?.id || 0}
              size={30}
            />
            <div className="desktop-only" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
                {(user?.full_name || '').trim().split(' ')[0] || 'User'}
              </span>
            </div>
            <ChevronDown size={14} color="var(--text-muted)" />
          </button>

          {showProfileMenu && (
            <div
              className="card"
              style={{
                position: 'absolute',
                right: 0,
                top: '48px',
                width: '300px',
                maxWidth: 'calc(100vw - 24px)',
                zIndex: 210,
                padding: '16px',
                boxShadow: 'var(--shadow-pop)',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-lg)',
                backgroundColor: '#ffffff'
              }}
            >
              {/* User Summary Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--border-light)' }}>
                <StudentAvatar
                  name={user?.full_name || 'User'}
                  profilePic={user?.profile_pic}
                  studentId={user?.id || 0}
                  size={44}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.full_name?.trim() || 'Klaso User'}
                  </div>
                  <span
                    className="badge"
                    style={{
                      marginTop: '3px',
                      backgroundColor: roleStyle.bg,
                      color: roleStyle.text,
                      border: `1px solid ${roleStyle.border}`,
                      textTransform: 'uppercase',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '1px 8px'
                    }}
                  >
                    {user?.role || 'user'}
                  </span>
                </div>
              </div>

              {/* Real Database Account Fields */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', padding: '12px 0', fontSize: '0.82rem', color: 'var(--text-main)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)' }}>
                  <Mail size={14} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {user?.email || 'No email recorded'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)' }}>
                  <Hash size={14} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>{user?.role === 'faculty' ? 'Faculty ID:' : user?.role === 'admin' ? 'Admin ID:' : 'Roll / ID:'}</strong>{' '}
                    {user?.reg_no || 'Not assigned'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: 'var(--text-muted)' }}>
                  <Building2 size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    <strong>Department:</strong> {user?.department || 'Not specified'}
                    {user?.role === 'student' && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>
                        Class: {[user?.year, user?.section].filter(Boolean).join(' • ') || 'Not assigned'}
                      </div>
                    )}
                    {user?.role !== 'student' && user?.designation && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-light)' }}>
                        {user.designation}
                      </div>
                    )}
                  </span>
                </div>

                {user?.role === 'student' && (
                  <div
                    style={{
                      marginTop: '4px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: (user?.total_classes || 0) === 0
                        ? 'var(--bg-subtle)'
                        : (user?.overall_attendance_percentage ?? 0) >= 75
                          ? 'var(--pastel-mint-bg)'
                          : 'var(--pastel-rose-bg)',
                      border: `1px solid ${(user?.total_classes || 0) === 0
                        ? 'var(--border-light)'
                        : (user?.overall_attendance_percentage ?? 0) >= 75
                          ? 'var(--pastel-mint-border)'
                          : 'var(--pastel-rose-border)'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.8rem' }}>
                      <BarChart3 size={14} /> Overall Attendance
                    </span>
                    <span
                      style={{
                        fontWeight: 800,
                        fontSize: '0.86rem',
                        color: (user?.total_classes || 0) === 0
                          ? 'var(--text-muted)'
                          : (user?.overall_attendance_percentage ?? 0) >= 75
                            ? 'var(--pastel-mint-text)'
                            : 'var(--pastel-rose-text)'
                      }}
                    >
                      {(user?.total_classes || 0) === 0
                        ? 'No classes yet'
                        : `${user?.overall_attendance_percentage ?? 0}% (${user?.attended_classes ?? 0}/${user?.total_classes ?? 0})`}
                    </span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-light)' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowProfileMenu(false);
                    navigate('/profile');
                  }}
                  style={{ width: '100%', justifyContent: 'center', fontSize: '0.82rem', padding: '8px 12px' }}
                >
                  <User size={15} /> View Full Profile
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={handleLogout}
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    fontSize: '0.82rem',
                    padding: '8px 12px',
                    backgroundColor: 'var(--pastel-rose-bg)',
                    color: 'var(--pastel-rose-text)',
                    border: '1px solid var(--pastel-rose-border)'
                  }}
                >
                  <LogOut size={15} /> Log Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
