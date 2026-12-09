import React, { useState, useEffect } from 'react';
import { UserCheck, Calendar, AlertTriangle, CheckCircle2, Bot, Layers, Target, Calculator } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SmartAttendanceCalculator } from '../components/SmartAttendanceCalculator';
import api from '../services/api';

export const AttendancePage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('subjects'); // 'subjects' | 'calculator'

  useEffect(() => {
    api.get('/students/attendance')
      .then((res) => setData(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading attendance records...
      </div>
    );
  }

  const overallPct = data?.overall_percentage ?? 0;
  const isGood = overallPct >= 75;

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
                backgroundColor: 'var(--pastel-mint-bg)',
                border: '1px solid var(--pastel-mint-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-mint-text)'
              }}
            >
              <UserCheck size={18} />
            </span>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Subject-Wise Attendance Breakdown
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Official attendance counts per course. The university threshold is <strong>75%</strong>.
          </p>
        </div>

        {/* Overall Percentage Badge */}
        <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: 600, textTransform: 'uppercase' }}>
              Overall Score
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: data?.status === 'No Data' ? 'var(--text-muted)' : (isGood ? 'var(--pastel-mint-text)' : 'var(--pastel-rose-text)'), lineHeight: 1 }}>
              {data?.status === 'No Data' ? 'N/A' : `${overallPct}%`}
            </div>
          </div>
          <div
            style={{
              padding: '6px 14px',
              borderRadius: 'var(--radius-full)',
              backgroundColor: isGood ? 'var(--pastel-mint-bg)' : 'var(--pastel-peach-bg)',
              border: `1px solid ${isGood ? 'var(--pastel-mint-border)' : 'var(--pastel-peach-border)'}`,
              fontSize: '0.82rem',
              fontWeight: 700,
              color: isGood ? 'var(--pastel-mint-text)' : 'var(--pastel-peach-text)'
            }}
          >
            {isGood ? '✅ Eligible' : '⚠️ Action Needed'}
          </div>
        </div>
      </div>

      {/* View Switcher: Subject Cards vs. Smart Calculator */}
      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={() => setActiveTab('subjects')}
          className="btn"
          style={{
            backgroundColor: activeTab === 'subjects' ? 'var(--primary-light)' : '#ffffff',
            color: activeTab === 'subjects' ? 'var(--primary-text)' : 'var(--text-muted)',
            border: activeTab === 'subjects' ? '1px solid var(--primary)' : '1px solid var(--border-light)',
            borderRadius: 'var(--radius-full)',
            padding: '8px 18px',
            fontSize: '0.84rem'
          }}
        >
          <Layers size={15} /> All Enrolled Subjects ({data?.subjects?.length || 0})
        </button>

        <button
          onClick={() => setActiveTab('calculator')}
          className="btn"
          style={{
            backgroundColor: activeTab === 'calculator' ? 'var(--pastel-lavender-bg)' : '#ffffff',
            color: activeTab === 'calculator' ? 'var(--pastel-lavender-text)' : 'var(--text-muted)',
            border: activeTab === 'calculator' ? '1px solid var(--pastel-lavender-accent)' : '1px solid var(--border-light)',
            borderRadius: 'var(--radius-full)',
            padding: '8px 18px',
            fontSize: '0.84rem'
          }}
        >
          <Calculator size={15} /> Smart Attendance Calculator
        </button>
      </div>

      {/* Tab 1: Subject Cards Grid */}
      {activeTab === 'subjects' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
          {data?.subjects?.map((subj) => {
            const subjGood = subj.percentage >= 75;
            const subjWarning = subj.percentage >= 65 && subj.percentage < 75;

            return (
              <div
                key={subj.subject_id}
                className="card card-hover"
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--border-light)',
                  borderTop: `4px solid ${subjGood ? 'var(--pastel-mint-accent)' : subjWarning ? 'var(--pastel-peach-accent)' : 'var(--pastel-rose-accent)'}`,
                  borderRadius: 'var(--radius-lg)',
                  padding: '22px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div>
                      <span
                        className="badge"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border-light)',
                          fontSize: '0.72rem',
                          fontWeight: 700
                        }}
                      >
                        {subj.subject_code}
                      </span>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                        {subj.subject_name}
                      </h3>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Prof. {subj.faculty_name}
                      </p>
                    </div>

                    <span
                      className="badge"
                      style={{
                        backgroundColor: subjGood ? 'var(--pastel-mint-bg)' : subjWarning ? 'var(--pastel-peach-bg)' : 'var(--pastel-rose-bg)',
                        color: subjGood ? 'var(--pastel-mint-text)' : subjWarning ? 'var(--pastel-peach-text)' : 'var(--pastel-rose-text)',
                        border: `1px solid ${subjGood ? 'var(--pastel-mint-border)' : subjWarning ? 'var(--pastel-peach-border)' : 'var(--pastel-rose-border)'}`,
                        fontSize: '0.72rem',
                        fontWeight: 700
                      }}
                    >
                      {subjGood ? 'Good' : subjWarning ? 'Low' : 'Critical'}
                    </span>
                  </div>

                  {/* Meter Progress Bar */}
                  <div style={{ margin: '18px 0 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Attendance Rate</span>
                      <span style={{ color: subjGood ? 'var(--pastel-mint-text)' : subjWarning ? 'var(--pastel-peach-text)' : 'var(--pastel-rose-text)' }}>
                        {subj.percentage}%
                      </span>
                    </div>

                    <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.min(100, subj.percentage)}%`,
                          height: '100%',
                          backgroundColor: subjGood ? 'var(--pastel-mint-accent)' : subjWarning ? 'var(--pastel-peach-accent)' : 'var(--pastel-rose-accent)',
                          borderRadius: 'var(--radius-full)',
                          transition: 'width 0.4s ease'
                        }}
                      />
                    </div>
                  </div>

                  {/* Stats Counter Chips */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr 1fr',
                      gap: '8px',
                      textAlign: 'center',
                      backgroundColor: 'var(--bg-subtle)',
                      padding: '10px 8px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-light)'
                    }}
                  >
                    <div>
                      <div style={{ color: 'var(--text-light)', fontSize: '0.72rem', fontWeight: 600 }}>Total Held</div>
                      <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-main)', marginTop: '1px' }}>
                        {subj.total_classes}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--pastel-mint-text)', fontSize: '0.72rem', fontWeight: 600 }}>Attended</div>
                      <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--pastel-mint-text)', marginTop: '1px' }}>
                        {subj.attended}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: 'var(--pastel-rose-text)', fontSize: '0.72rem', fontWeight: 600 }}>Missed</div>
                      <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--pastel-rose-text)', marginTop: '1px' }}>
                        {subj.missed}
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI Catch-Up Shortcut if attendance is low */}
                {subj.percentage < 75 && subj.total_classes > 0 && (
                  <button
                    className="btn btn-ai"
                    onClick={() => navigate('/ai-study-buddy')}
                    style={{
                      width: '100%',
                      marginTop: '16px',
                      fontSize: '0.82rem',
                      padding: '8px 12px'
                    }}
                  >
                    <Bot size={14} /> Catch up on {subj.subject_code} with AI
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Full Smart Calculator View */}
      {activeTab === 'calculator' && (
        <SmartAttendanceCalculator attendanceData={data} />
      )}
    </div>
  );
};
