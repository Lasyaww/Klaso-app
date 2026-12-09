import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';
import { Bell, Search, LogOut, User, AlertTriangle, BookOpen, Check } from 'lucide-react';
import api from '../services/api';

export const Navbar = ({ onSearch }) => {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (user) {
      api.get('/notifications')
        .then((res) => setNotifications(res || []))
        .catch(() => {});
    }
  }, [user]);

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
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setShowNotifs(!showNotifs)}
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

        {/* Profile Pill & Logout */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'var(--bg-subtle)',
            padding: '4px 8px 4px 4px',
            borderRadius: 'var(--radius-full)',
            border: '1px solid var(--border-light)'
          }}
        >
          <img
            src={user?.profile_pic || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150"}
            alt="Profile"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '1.5px solid var(--primary-light)'
            }}
          />
          <div className="desktop-only" style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.2 }}>
              {user?.full_name?.split(' ')[0] || 'User'}
            </span>
          </div>
          <button
            onClick={logout}
            title="Log Out"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              padding: '2px 4px',
              borderRadius: 'var(--radius-sm)'
            }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </header>
  );
};
