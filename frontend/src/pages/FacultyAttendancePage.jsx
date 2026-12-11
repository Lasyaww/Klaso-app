import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  UserCheck,
  Check,
  X,
  Save,
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Users,
  Search,
  Filter,
  ArrowUpDown,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Info,
  BookOpen
} from 'lucide-react';
import api from '../services/api';
import { StudentAvatar } from '../components/StudentAvatar';

export const FacultyAttendancePage = () => {
  const { classId } = useParams();
  const navigate = useNavigate();

  const [classData, setClassData] = useState(null);
  const [attendanceDate, setAttendanceDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Search, filter, and sort state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'present', 'absent', 'low'
  const [sortBy, setSortBy] = useState('name_asc'); // 'name_asc', 'reg_asc', 'pct_low', 'pct_high'

  const [noClassesError, setNoClassesError] = useState('');

  useEffect(() => {
    if (!classId) {
      setLoading(true);
      api.get('/faculty/classes')
        .then((cls) => {
          if (cls && cls.length > 0) {
            navigate(`/faculty/attendance/${cls[0].id}`, { replace: true });
          } else {
            setNoClassesError('No classes are currently assigned to your faculty account.');
            setLoading(false);
          }
        })
        .catch(() => {
          navigate('/dashboard');
        });
      return;
    }
    fetchClassStudents();
  }, [classId, attendanceDate]);

  const fetchClassStudents = () => {
    setLoading(true);
    api
      .get(`/faculty/classes/${classId}/students?date=${attendanceDate}`)
      .then((res) => {
        setClassData(res);
        setStudents(res.students || []);
      })
      .catch((err) => console.error('Error fetching class students:', err))
      .finally(() => setLoading(false));
  };

  const handleToggleStatus = (stId, status) => {
    setStudents((prev) =>
      prev.map((st) =>
        st.student_id === stId ? { ...st, current_status: status } : st
      )
    );
  };

  const handleMarkAll = (status) => {
    setStudents((prev) =>
      prev.map((st) => ({ ...st, current_status: status }))
    );
  };

  const handleSetToday = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    setAttendanceDate(todayStr);
  };

  // Submit attendance to backend
  const handleConfirmSaveAttendance = () => {
    setSaving(true);
    const records = students.map((st) => ({
      student_id: st.student_id,
      status: st.current_status
    }));

    api
      .post('/faculty/attendance', {
        class_session_id: Number(classId),
        date: attendanceDate,
        records
      })
      .then(() => {
        setShowConfirmModal(false);
        alert(
          `Attendance successfully finalized for ${classData?.subject_name} on ${attendanceDate}!`
        );
        navigate('/dashboard');
      })
      .catch((err) => {
        alert(err.message || 'Failed to save attendance log.');
      })
      .finally(() => setSaving(false));
  };

  // Dynamic Live Summary Metrics
  const summaryMetrics = useMemo(() => {
    const total = students.length;
    const present = students.filter((s) => s.current_status === 'present').length;
    const absent = students.filter((s) => s.current_status === 'absent').length;
    const marked = present + absent;
    const presentRate = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
    const lowCount = students.filter((s) => s.is_low_attendance).length;

    return { total, present, absent, marked, presentRate, lowCount };
  }, [students]);

  // Filtered & Sorted Student Roster
  const filteredStudents = useMemo(() => {
    return students
      .filter((st) => {
        // Search filter (name, reg_no, email)
        const q = searchTerm.toLowerCase().trim();
        const matchesSearch =
          !q ||
          (st.full_name && st.full_name.toLowerCase().includes(q)) ||
          (st.reg_no && st.reg_no.toLowerCase().includes(q)) ||
          (st.email && st.email.toLowerCase().includes(q));

        if (!matchesSearch) return false;

        // Status filter
        if (statusFilter === 'present') return st.current_status === 'present';
        if (statusFilter === 'absent') return st.current_status === 'absent';
        if (statusFilter === 'low') return st.is_low_attendance;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name_asc') {
          return (a.full_name || '').localeCompare(b.full_name || '');
        }
        if (sortBy === 'reg_asc') {
          return (a.reg_no || '').localeCompare(b.reg_no || '');
        }
        if (sortBy === 'pct_low') {
          return a.attendance_percentage - b.attendance_percentage;
        }
        if (sortBy === 'pct_high') {
          return b.attendance_percentage - a.attendance_percentage;
        }
        return 0;
      });
  }, [students, searchTerm, statusFilter, sortBy]);

  // Absent students preview for confirmation modal
  const absentStudents = useMemo(() => {
    return students.filter((st) => st.current_status === 'absent');
  }, [students]);

  if (loading) {
    return (
      <div
        style={{
          padding: '60px 20px',
          textAlign: 'center',
          color: 'var(--text-muted)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px'
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            border: '3px solid var(--pastel-peach-border, #fed7aa)',
            borderTopColor: 'var(--pastel-peach-text, #c2410c)',
            animation: 'spin 0.8s linear infinite'
          }}
        />
        <span style={{ fontSize: '0.95rem', fontWeight: 600 }}>
          Loading Class Roster & Attendance Register...
        </span>
      </div>
    );
  }

  if (noClassesError) {
    return (
      <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
        <h3 style={{ marginBottom: '8px' }}>No Assigned Classes</h3>
        <p>{noClassesError}</p>
        <button className="btn btn-primary" onClick={() => navigate('/dashboard')} style={{ marginTop: '14px' }}>
          Return to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        maxWidth: '1150px',
        margin: '0 auto',
        width: '100%',
        paddingBottom: '80px'
      }}
    >
      {/* 1. Header & Navigation */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px'
        }}
      >
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '10px',
              borderRadius: 'var(--radius-sm, 10px)'
            }}
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                backgroundColor: 'var(--pastel-lavender-bg, #f5f3ff)',
                color: 'var(--pastel-lavender-text, #6d28d9)',
                border: '1px solid var(--pastel-lavender-border, #ddd6fe)',
                padding: '3px 10px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700
              }}
            >
              {classData?.slot && <span style={{ marginRight: '6px' }}>Slot {classData.slot} •</span>}
              {classData?.subject_code || 'CLASS'}
            </span>
            <h1
              style={{
                fontSize: '1.65rem',
                fontWeight: 800,
                color: 'var(--text-main, #1e293b)',
                margin: 0
              }}
            >
              Mark Attendance: {classData?.subject_name}
            </h1>
          </div>
        </div>

        {/* Finalize Button */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowConfirmModal(true)}
          disabled={saving || students.length === 0 || classData?.is_slot_active === false}
          style={{
            padding: '11px 20px',
            fontSize: '0.9rem',
            fontWeight: 700,
            borderRadius: 'var(--radius-md, 12px)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 14px rgba(124, 58, 237, 0.2)'
          }}
        >
          <Save size={16} /> Finalize Attendance
        </button>
      </div>

      {classData?.is_slot_active === false && (
        <div
          className="card"
          style={{
            backgroundColor: '#fef2f2',
            borderColor: '#fecaca',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '14px 18px'
          }}
        >
          <AlertTriangle size={18} />
          <div>
            <strong>Attendance Locked for {attendanceDate}:</strong>{' '}
            {classData?.slot_restriction_reason || 'This slot is not active on the selected date.'}
          </div>
        </div>
      )}

      {/* 2. Academic Session Metadata Card */}
      <div
        className="card"
        style={{
          background: '#ffffff',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '1px solid var(--border-light, #e2e8f0)',
          padding: '18px 22px',
          boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: '#475569' }}>
            <BookOpen size={16} style={{ color: 'var(--primary, #7c3aed)' }} />
            <span>
              <strong>{classData?.semester || 'Semester'}</strong> — {classData?.section || 'Section'}
            </span>
          </div>

          <div style={{ width: '1px', height: '18px', backgroundColor: '#e2e8f0' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: '#475569' }}>
            <Clock size={16} style={{ color: 'var(--pastel-blue-text, #0369a1)' }} />
            <span>
              {classData?.day_of_week || 'Today'}, <strong>{classData?.start_time} – {classData?.end_time}</strong>
            </span>
          </div>

          <div style={{ width: '1px', height: '18px', backgroundColor: '#e2e8f0' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: '#475569' }}>
            <MapPin size={16} style={{ color: 'var(--pastel-peach-text, #c2410c)' }} />
            <span>
              Room <strong>{classData?.room_number}</strong> ({classData?.building_name})
            </span>
          </div>

          <div style={{ width: '1px', height: '18px', backgroundColor: '#e2e8f0' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: '#475569' }}>
            <Users size={16} style={{ color: 'var(--pastel-mint-text, #15803d)' }} />
            <span>
              Faculty: <strong>{classData?.faculty_name}</strong>
            </span>
          </div>
        </div>

        {/* Date Selector with "Today" Shortcut */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <input
              type="date"
              className="form-control"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              style={{
                padding: '7px 12px',
                fontSize: '0.85rem',
                borderRadius: '10px',
                border: '1.5px solid var(--border-medium, #cbd5e1)',
                color: 'var(--text-main, #1e293b)',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            />
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSetToday}
            style={{
              padding: '7px 12px',
              fontSize: '0.8rem',
              fontWeight: 600,
              borderRadius: '10px'
            }}
          >
            Today
          </button>
        </div>
      </div>

      {/* 3. Live Dynamic Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px'
        }}
      >
        {/* Card 1: Total Enrolled */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid var(--border-light, #e2e8f0)',
            padding: '16px 20px',
            boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>
              Total Enrolled
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main, #1e293b)', marginTop: '2px' }}>
              {summaryMetrics.total}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>
              Official class roster
            </div>
          </div>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              backgroundColor: 'var(--pastel-blue-bg, #f0f9ff)',
              border: '1px solid var(--pastel-blue-border, #bae6fd)',
              color: 'var(--pastel-blue-text, #0369a1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Users size={20} />
          </div>
        </div>

        {/* Card 2: Present Count */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid var(--pastel-mint-border, #bbf7d0)',
            padding: '16px 20px',
            boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--pastel-mint-text, #15803d)', textTransform: 'uppercase' }}>
              Present Today
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--pastel-mint-text, #15803d)', marginTop: '2px' }}>
              {summaryMetrics.present}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#16a34a', marginTop: '2px', fontWeight: 600 }}>
              {summaryMetrics.presentRate}% attendance rate
            </div>
          </div>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              backgroundColor: 'var(--pastel-mint-bg, #f0fdf4)',
              border: '1px solid var(--pastel-mint-border, #bbf7d0)',
              color: 'var(--pastel-mint-text, #15803d)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <CheckCircle2 size={20} />
          </div>
        </div>

        {/* Card 3: Absent Count */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid var(--pastel-rose-border, #fecdd3)',
            padding: '16px 20px',
            boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--pastel-rose-text, #be123c)', textTransform: 'uppercase' }}>
              Absent Today
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--pastel-rose-text, #be123c)', marginTop: '2px' }}>
              {summaryMetrics.absent}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#e11d48', marginTop: '2px' }}>
              Will receive AI Recovery
            </div>
          </div>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              backgroundColor: 'var(--pastel-rose-bg, #fff1f2)',
              border: '1px solid var(--pastel-rose-border, #fecdd3)',
              color: 'var(--pastel-rose-text, #be123c)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={20} />
          </div>
        </div>

        {/* Card 4: Attendance Completion */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid var(--pastel-lavender-border, #ddd6fe)',
            padding: '16px 20px',
            boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}
        >
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--pastel-lavender-text, #6d28d9)', textTransform: 'uppercase' }}>
              Completion Progress
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--pastel-lavender-text, #6d28d9)', marginTop: '2px' }}>
              {summaryMetrics.marked} / {summaryMetrics.total}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#6d28d9', marginTop: '2px', fontWeight: 600 }}>
              {summaryMetrics.total > 0 && summaryMetrics.marked === summaryMetrics.total
                ? '✓ Ready to finalize'
                : 'Pending markings'}
            </div>
          </div>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              backgroundColor: 'var(--pastel-lavender-bg, #f5f3ff)',
              border: '1px solid var(--pastel-lavender-border, #ddd6fe)',
              color: 'var(--pastel-lavender-text, #6d28d9)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <UserCheck size={20} />
          </div>
        </div>
      </div>

      {/* 4. Roster Toolbar (Search, Filter, Sort & Bulk Actions) */}
      <div
        className="card"
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          border: '1px solid var(--border-light, #e2e8f0)',
          padding: '16px 20px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))'
        }}
      >
        {/* Search input */}
        <div style={{ position: 'relative', minWidth: '260px', flex: '1 1 280px' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#94a3b8'
            }}
          />
          <input
            type="text"
            className="form-control"
            placeholder="Search by name, roll no, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              paddingLeft: '36px',
              borderRadius: '10px',
              fontSize: '0.85rem'
            }}
          />
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            style={{
              padding: '6px 12px',
              borderRadius: '10px',
              border: statusFilter === 'all' ? '1.5px solid var(--primary, #7c3aed)' : '1px solid #e2e8f0',
              backgroundColor: statusFilter === 'all' ? 'var(--pastel-lavender-bg, #f5f3ff)' : '#ffffff',
              color: statusFilter === 'all' ? 'var(--pastel-lavender-text, #6d28d9)' : '#64748b',
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            All ({summaryMetrics.total})
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('present')}
            style={{
              padding: '6px 12px',
              borderRadius: '10px',
              border: statusFilter === 'present' ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
              backgroundColor: statusFilter === 'present' ? '#f0fdf4' : '#ffffff',
              color: statusFilter === 'present' ? '#15803d' : '#64748b',
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            Present ({summaryMetrics.present})
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('absent')}
            style={{
              padding: '6px 12px',
              borderRadius: '10px',
              border: statusFilter === 'absent' ? '1.5px solid #e11d48' : '1px solid #e2e8f0',
              backgroundColor: statusFilter === 'absent' ? '#fff1f2' : '#ffffff',
              color: statusFilter === 'absent' ? '#be123c' : '#64748b',
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            Absent ({summaryMetrics.absent})
          </button>

          {summaryMetrics.lowCount > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter('low')}
              style={{
                padding: '6px 12px',
                borderRadius: '10px',
                border: statusFilter === 'low' ? '1.5px solid #ea580c' : '1px solid #e2e8f0',
                backgroundColor: statusFilter === 'low' ? '#fff7ed' : '#ffffff',
                color: statusFilter === 'low' ? '#c2410c' : '#64748b',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              At-Risk (&lt;75%) ({summaryMetrics.lowCount})
            </button>
          )}
        </div>

        {/* Sort & Bulk Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              fontSize: '0.8rem',
              color: '#334155',
              fontWeight: 600,
              backgroundColor: '#ffffff',
              cursor: 'pointer'
            }}
          >
            <option value="name_asc">Sort: Name (A-Z)</option>
            <option value="reg_asc">Sort: Reg No (Asc)</option>
            <option value="pct_low">Sort: Attendance (Low → High)</option>
            <option value="pct_high">Sort: Attendance (High → Low)</option>
          </select>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleMarkAll('present')}
            style={{
              padding: '6px 12px',
              fontSize: '0.8rem',
              fontWeight: 600,
              backgroundColor: '#f0fdf4',
              color: '#15803d',
              borderColor: '#bbf7d0',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <Check size={14} /> Mark All Present
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleMarkAll('absent')}
            style={{
              padding: '6px 12px',
              fontSize: '0.8rem',
              fontWeight: 600,
              backgroundColor: '#fff1f2',
              color: '#be123c',
              borderColor: '#fecdd3',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <X size={14} /> Mark All Absent
          </button>
        </div>
      </div>

      {/* 5. Student Roster Register */}
      <div
        className="card"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid var(--border-light, #e2e8f0)',
          padding: 0,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-sm, 0 2px 8px rgba(0,0,0,0.04))'
        }}
      >
        <div className="table-responsive">
          <table className="klaso-table" style={{ margin: 0 }}>
            <thead>
              <tr style={{ backgroundColor: '#faf9f6', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '14px 20px', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748b' }}>
                  Student
                </th>
                <th style={{ padding: '14px 16px', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748b' }}>
                  Reg Number & Email
                </th>
                <th style={{ padding: '14px 16px', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748b' }}>
                  Subject Attendance Health
                </th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#64748b' }}>
                  Today's Status
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length > 0 ? (
                filteredStudents.map((st) => {
                  const isPresent = st.current_status === 'present';
                  const isAbsent = st.current_status === 'absent';
                  const hasLogs = (st.total_classes || 0) > 0;

                  return (
                    <tr
                      key={st.student_id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#fafafa')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      {/* Column 1: Student Avatar & Full Name */}
                      <td style={{ padding: '12px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <StudentAvatar
                            name={st.full_name}
                            profilePic={st.profile_pic}
                            studentId={st.student_id}
                            size={40}
                          />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1e293b' }}>
                              {st.full_name}
                            </div>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                color: '#94a3b8'
                              }}
                            >
                              ID: #{st.student_id}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Reg Number & Disambiguating Email */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              backgroundColor: '#f1f5f9',
                              color: '#334155',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              fontFamily: 'monospace',
                              width: 'fit-content'
                            }}
                          >
                            {st.reg_no || 'NO_REG'}
                          </span>
                          <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            {st.email}
                          </span>
                        </div>
                      </td>

                      {/* Column 3: Cumulative Subject Attendance */}
                      <td style={{ padding: '12px 16px' }}>
                        {hasLogs ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '200px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.86rem',
                                  color: st.attendance_percentage < 75 ? '#be123c' : '#15803d'
                                }}
                              >
                                {st.attendance_percentage}%
                              </span>
                              <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                {st.attended_classes}/{st.total_classes} classes
                              </span>
                            </div>
                            {/* Visual Progress Bar */}
                            <div
                              style={{
                                width: '100%',
                                height: '6px',
                                backgroundColor: '#e2e8f0',
                                borderRadius: '3px',
                                overflow: 'hidden'
                              }}
                            >
                              <div
                                style={{
                                  width: `${Math.min(st.attendance_percentage, 100)}%`,
                                  height: '100%',
                                  backgroundColor:
                                    st.attendance_percentage < 75
                                      ? '#f43f5e'
                                      : '#10b981',
                                  borderRadius: '3px'
                                }}
                              />
                            </div>
                            {st.is_low_attendance && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  color: '#c2410c',
                                  backgroundColor: '#fff7ed',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  width: 'fit-content'
                                }}
                              >
                                ⚠ Under 75% Threshold
                              </span>
                            )}
                          </div>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              color: '#64748b',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: '6px'
                            }}
                          >
                            <Info size={12} /> New / No Past Logs
                          </span>
                        )}
                      </td>

                      {/* Column 4: Present / Absent Segmented Controls */}
                      <td style={{ padding: '12px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(st.student_id, 'present')}
                            style={{
                              padding: '8px 16px',
                              borderRadius: '20px',
                              border: isPresent
                                ? '1.5px solid var(--pastel-mint-border, #bbf7d0)'
                                : '1px solid #e2e8f0',
                              cursor: 'pointer',
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              backgroundColor: isPresent
                                ? 'var(--pastel-mint-bg, #f0fdf4)'
                                : '#ffffff',
                              color: isPresent
                                ? 'var(--pastel-mint-text, #15803d)'
                                : '#64748b',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              boxShadow: isPresent ? '0 2px 6px rgba(22, 163, 74, 0.15)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <Check size={14} /> Present
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(st.student_id, 'absent')}
                            style={{
                              padding: '8px 16px',
                              borderRadius: '20px',
                              border: isAbsent
                                ? '1.5px solid var(--pastel-rose-border, #fecdd3)'
                                : '1px solid #e2e8f0',
                              cursor: 'pointer',
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              backgroundColor: isAbsent
                                ? 'var(--pastel-rose-bg, #fff1f2)'
                                : '#ffffff',
                              color: isAbsent
                                ? 'var(--pastel-rose-text, #be123c)'
                                : '#64748b',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              boxShadow: isAbsent ? '0 2px 6px rgba(225, 29, 72, 0.15)' : 'none',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <X size={14} /> Absent
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={4} style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                    No students match your filter or search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Sticky Floating Bottom Action Bar */}
      <div
        style={{
          position: 'fixed',
          bottom: '24px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 48px)',
          maxWidth: '850px',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid var(--border-medium, #cbd5e1)',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.04)',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 100
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: '#10b981'
            }}
          />
          <div>
            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#1e293b' }}>
              {summaryMetrics.marked} of {summaryMetrics.total} students marked
            </span>
            <span style={{ fontSize: '0.82rem', color: '#64748b', marginLeft: '8px' }}>
              ({summaryMetrics.present} Present, {summaryMetrics.absent} Absent)
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowConfirmModal(true)}
          disabled={saving || students.length === 0}
          style={{
            padding: '10px 22px',
            fontSize: '0.88rem',
            fontWeight: 700,
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 3px 10px rgba(124, 58, 237, 0.25)'
          }}
        >
          <Save size={16} /> {saving ? 'Saving Log...' : 'Finalize & Save'}
        </button>
      </div>

      {/* 7. Finalization Confirmation Dialog Modal */}
      {showConfirmModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '16px'
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              boxShadow: 'var(--shadow-xl, 0 20px 40px rgba(0,0,0,0.15))',
              border: '1px solid var(--border-light, #e2e8f0)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--pastel-peach-bg, #fff7ed)',
                  color: 'var(--pastel-peach-text, #c2410c)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <CheckCircle2 size={20} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1e293b', margin: 0 }}>
                Confirm Attendance Finalization
              </h3>
            </div>

            <p style={{ fontSize: '0.88rem', color: '#64748b', margin: 0, lineHeight: 1.5 }}>
              You are about to finalize attendance for <strong>{classData?.subject_name}</strong> ({classData?.subject_code}) for date <strong>{attendanceDate}</strong>.
            </p>

            {/* Attendance breakdown summary */}
            <div
              style={{
                backgroundColor: '#faf9f6',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                padding: '14px 18px',
                display: 'flex',
                justifyContent: 'space-around',
                textAlign: 'center'
              }}
            >
              <div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#15803d' }}>
                  {summaryMetrics.present}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>
                  PRESENT
                </div>
              </div>
              <div style={{ width: '1px', backgroundColor: '#e2e8f0' }} />
              <div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#be123c' }}>
                  {summaryMetrics.absent}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>
                  ABSENT
                </div>
              </div>
              <div style={{ width: '1px', backgroundColor: '#e2e8f0' }} />
              <div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#6d28d9' }}>
                  {summaryMetrics.presentRate}%
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600 }}>
                  ATTENDANCE
                </div>
              </div>
            </div>

            {/* Absent notice */}
            {absentStudents.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--pastel-peach-bg, #fff7ed)',
                  border: '1px solid var(--pastel-peach-border, #fed7aa)',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '0.8rem',
                  color: 'var(--pastel-peach-text, #c2410c)'
                }}
              >
                <strong>Notice:</strong> {absentStudents.length} student(s) marked absent (
                {absentStudents.map((s) => s.full_name).join(', ')}) will automatically receive
                Klaso AI Missed Class Recovery content.
              </div>
            )}

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowConfirmModal(false)}
                disabled={saving}
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                Review Register
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmSaveAttendance}
                disabled={saving}
                style={{
                  padding: '8px 18px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {saving ? 'Finalizing...' : 'Yes, Finalize & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
