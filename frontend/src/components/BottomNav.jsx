import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Calendar, UserCheck, Bot, User, Clock, BookOpen, BarChart3, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const BottomNav = () => {
  const { user } = useAuth();
  const role = user?.role || 'student';

  // Mobile navigation tabs based on role
  const studentTabs = [
    { name: 'Home', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Schedule', path: '/timetable', icon: Clock },
    { name: 'Attendance', path: '/attendance', icon: UserCheck },
    { name: 'Results', path: '/results', icon: BarChart3 },
    { name: 'AI Recovery', path: '/ai-study-buddy', icon: Bot, highlight: true },
  ];

  const facultyTabs = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Attendance', path: '/faculty/attendance', icon: UserCheck },
    { name: 'Assessments', path: '/faculty/assessments', icon: ClipboardCheck },
    { name: 'Materials', path: '/notes', icon: BookOpen },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const adminTabs = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Control', path: '/admin/management', icon: UserCheck },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const tabs = role === 'admin' ? adminTabs : role === 'faculty' ? facultyTabs : studentTabs;

  return (
    <nav
      className="mobile-only"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: '64px',
        backgroundColor: 'rgba(255, 255, 255, 0.94)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderTop: '1px solid var(--border-light)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        zIndex: 1000,
        padding: '0 8px',
        boxShadow: '0 -2px 12px rgba(0, 0, 0, 0.04)'
      }}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.path}
            to={tab.path}
            style={({ isActive }) => ({
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '3px',
              textDecoration: 'none',
              padding: '6px 12px',
              borderRadius: '16px',
              color: isActive
                ? (tab.highlight ? '#7c3aed' : 'var(--primary)')
                : '#64748b',
              backgroundColor: isActive
                ? (tab.highlight ? 'var(--pastel-lavender-bg)' : 'var(--primary-light)')
                : 'transparent',
              transition: 'all 0.18s ease'
            })}
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={20}
                  color={isActive ? (tab.highlight ? '#7c3aed' : 'var(--primary)') : '#64748b'}
                  strokeWidth={isActive ? 2.3 : 1.8}
                />
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: isActive ? 700 : 500,
                    letterSpacing: '-0.01em'
                  }}
                >
                  {tab.name}
                </span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
};

