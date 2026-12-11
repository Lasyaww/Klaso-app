import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Clock, BookOpen, Bot, Award,
  Users, UserCheck, Building, ShieldCheck, User,
  Library, Layers, ChevronLeft, ChevronRight, Sparkles, ClipboardCheck, BarChart3
} from 'lucide-react';

export const Sidebar = ({ isCollapsed, setIsCollapsed }) => {
  const { user } = useAuth();
  const role = user?.role || 'student';

  const studentNav = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Timetable', path: '/timetable', icon: Clock },
    { name: 'Attendance', path: '/attendance', icon: UserCheck },
    { name: 'Course Materials', path: '/notes', icon: BookOpen },
    { name: 'Results', path: '/results', icon: BarChart3 },
    { name: 'My Semesters', path: '/semesters', icon: Library },
    { name: 'AI Recovery', path: '/ai-study-buddy', icon: Bot, highlight: true },
    { name: 'Quizzes', path: '/quizzes', icon: Award },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const facultyNav = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Mark Attendance', path: '/faculty/attendance', icon: UserCheck },
    { name: 'Assessments', path: '/faculty/assessments', icon: ClipboardCheck },
    { name: 'Course Materials', path: '/notes', icon: BookOpen },
    { name: 'AI Quiz Studio', path: '/dashboard', state: { openQuizStudio: true }, icon: Award },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const adminNav = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Bulk Register Users', path: '/admin/bulk-register', icon: Users },
    { name: 'Users Control', path: '/admin/management', icon: ShieldCheck },
    { name: 'Profile', path: '/profile', icon: User },
  ];

  const navItems = role === 'admin' ? adminNav : role === 'faculty' ? facultyNav : studentNav;

  return (
    <aside
      className="desktop-only"
      style={{
        width: isCollapsed ? '72px' : '230px',
        backgroundColor: '#ffffff',
        borderRight: '1px solid var(--border-light)',
        minHeight: 'calc(100vh - 60px)',
        padding: isCollapsed ? '20px 10px' : '20px 14px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'width 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'sticky',
        top: '60px',
        height: 'calc(100vh - 60px)',
        zIndex: 50,
        userSelect: 'none'
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {!isCollapsed && (
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--text-light)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              paddingLeft: '12px',
              marginBottom: '6px'
            }}
          >
            Navigation
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.name}
              to={item.path}
              state={item.state}
              end={item.path === '/dashboard'}
              title={isCollapsed ? item.name : undefined}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: isCollapsed ? '10px 0' : '10px 14px',
                justifyContent: isCollapsed ? 'center' : 'flex-start',
                borderRadius: 'var(--radius-md)',
                textDecoration: 'none',
                fontSize: '0.9rem',
                fontWeight: isActive ? 600 : 500,
                color: isActive
                  ? (item.highlight ? 'var(--pastel-lavender-text)' : 'var(--primary-text)')
                  : 'var(--text-muted)',
                backgroundColor: isActive
                  ? (item.highlight ? 'var(--pastel-lavender-bg)' : 'var(--primary-light)')
                  : 'transparent',
                border: isActive
                  ? (item.highlight ? '1px solid var(--pastel-lavender-border)' : '1px solid #e0e7ff')
                  : '1px solid transparent',
                transition: 'all 0.16s ease'
              })}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={19}
                    color={isActive
                      ? (item.highlight ? '#7c3aed' : 'var(--primary)')
                      : '#64748b'}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    style={{ flexShrink: 0 }}
                  />
                  {!isCollapsed && (
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.name}
                    </span>
                  )}
                  {!isCollapsed && item.highlight && (
                    <span
                      style={{
                        marginLeft: 'auto',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        backgroundColor: '#ede9fe',
                        color: '#7c3aed',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        textTransform: 'uppercase'
                      }}
                    >
                      AI
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>

      {/* Collapse Toggle Button */}
      <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-light)' }}>
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="btn btn-secondary"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          style={{
            width: '100%',
            padding: '8px',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'space-between',
            borderRadius: 'var(--radius-md)',
            color: 'var(--text-muted)'
          }}
        >
          {!isCollapsed && <span>Collapse Sidebar</span>}
          {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>
    </aside>
  );
};
