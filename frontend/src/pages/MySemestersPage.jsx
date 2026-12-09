import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { BookOpen, AlertCircle, CheckCircle2, AlertTriangle, Layers, ChevronRight, GraduationCap } from 'lucide-react';

export const MySemestersPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/students/semesters')
      .then(res => setData(res))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading academic journey...</div>;
  }

  if (!data) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Top Header Card */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #faf9f6 100%)',
          borderRadius: 'var(--radius-xl)',
          padding: '24px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-peach-bg)',
                border: '1px solid var(--pastel-peach-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-peach-text)'
              }}
            >
              <GraduationCap size={18} />
            </span>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              My Semesters & Academic Progress
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Curriculum overview, enrolled semester tracks, and subject-wise completion status.
          </p>
        </div>
      </div>

      {/* Progress Section */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #f5f3ff 0%, #e0f2fe 60%, #ede9fe 100%)',
          border: '1px solid rgba(167, 139, 250, 0.25)',
          borderRadius: 'var(--radius-xl)',
          padding: '24px 28px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Semester {data.progress.semester_number} Overview
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '2px' }}>Current Active Academic Term</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: data.progress.overall_attendance_percentage >= 75 ? 'var(--pastel-mint-text)' : data.progress.overall_attendance_percentage >= 65 ? 'var(--pastel-peach-text)' : 'var(--pastel-rose-text)', lineHeight: 1 }}>
              {data.progress.overall_attendance_percentage}%
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-light)', textTransform: 'uppercase', fontWeight: 600, marginTop: '2px' }}>
              Term Attendance
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
          <div style={{ background: '#ffffff', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Layers size={22} color="var(--primary)" />
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>{data.progress.total_subjects}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Total Subjects</div>
            </div>
          </div>

          <div style={{ background: 'var(--pastel-mint-bg)', border: '1px solid var(--pastel-mint-border)', padding: '14px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <CheckCircle2 size={22} color="var(--pastel-mint-text)" />
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--pastel-mint-text)' }}>{data.progress.good_attendance_count}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--pastel-mint-text)' }}>Good Standing</div>
            </div>
          </div>

          <div style={{ background: 'var(--pastel-peach-bg)', border: '1px solid var(--pastel-peach-border)', padding: '14px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <AlertTriangle size={22} color="var(--pastel-peach-text)" />
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--pastel-peach-text)' }}>{data.progress.low_attendance_count}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--pastel-peach-text)' }}>Needs Attention</div>
            </div>
          </div>

          <div style={{ background: 'var(--pastel-rose-bg)', border: '1px solid var(--pastel-rose-border)', padding: '14px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <AlertCircle size={22} color="var(--pastel-rose-text)" />
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--pastel-rose-text)' }}>{data.progress.critical_attendance_count}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--pastel-rose-text)' }}>Critical Status</div>
            </div>
          </div>
        </div>
      </div>

      {/* Semesters Grid */}
      <div>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '14px' }}>
          Semester Progression
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {data.semesters.map(sem => (
            <div
              key={sem.semester_number}
              onClick={() => navigate(`/semesters/${sem.semester_number}`)}
              className="card card-hover"
              style={{
                cursor: 'pointer',
                border: sem.is_current ? '1.5px solid var(--primary)' : '1px solid var(--border-light)',
                backgroundColor: sem.is_current ? 'var(--pastel-lavender-bg)' : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                padding: '20px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ fontSize: '1.15rem', fontWeight: 800, color: sem.is_current ? 'var(--primary-text)' : 'var(--text-main)' }}>
                  {sem.title}
                </h4>
                <div style={{
                  backgroundColor: sem.status === 'Completed' ? 'var(--pastel-mint-bg)' : sem.status === 'Upcoming' ? 'var(--bg-subtle)' : 'var(--primary-light)',
                  color: sem.status === 'Completed' ? 'var(--pastel-mint-text)' : sem.status === 'Upcoming' ? 'var(--text-muted)' : 'var(--primary-text)',
                  border: `1px solid ${sem.status === 'Completed' ? 'var(--pastel-mint-border)' : 'var(--border-light)'}`,
                  padding: '3px 10px',
                  borderRadius: '12px',
                  fontSize: '0.72rem',
                  fontWeight: 700
                }}>
                  {sem.status}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                <BookOpen size={15} />
                <span>{sem.subject_count} Courses Enrolled</span>
              </div>

              <div style={{ marginTop: 'auto', paddingTop: '14px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'flex-end' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--primary)' }}>
                  View Courses <ChevronRight size={15} />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
