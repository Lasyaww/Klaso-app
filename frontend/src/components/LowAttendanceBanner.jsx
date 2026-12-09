import React from 'react';
import { AlertTriangle, AlertOctagon, CheckCircle2, Bot, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const LowAttendanceBanner = ({ overallPercentage, lowSubjects = [], status }) => {
  const navigate = useNavigate();

  if (status === 'No Data' || (overallPercentage === 0 && lowSubjects.length === 0)) {
    return (
      <div
        className="card"
        style={{
          backgroundColor: '#ffffff',
          borderColor: 'var(--border-light)',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}
      >
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            backgroundColor: 'var(--bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-light)',
            flexShrink: 0
          }}
        >
          <CheckCircle2 size={24} />
        </div>
        <div>
          <h4 style={{ color: 'var(--text-main)', fontSize: '0.95rem', fontWeight: 700 }}>No Attendance Records Yet</h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '2px' }}>
            Classes haven't been recorded for your semester yet.
          </p>
        </div>
      </div>
    );
  }

  if (overallPercentage >= 75 && lowSubjects.length === 0) {
    return (
      <div
        className="card"
        style={{
          backgroundColor: 'var(--pastel-mint-bg)',
          borderColor: 'var(--pastel-mint-border)',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}
      >
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid var(--pastel-mint-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--pastel-mint-text)',
            flexShrink: 0
          }}
        >
          <CheckCircle2 size={24} />
        </div>
        <div>
          <h4 style={{ color: 'var(--pastel-mint-text)', fontSize: '1rem', fontWeight: 800 }}>
            Attendance in Good Standing ✨
          </h4>
          <p style={{ color: 'var(--text-main)', fontSize: '0.85rem', marginTop: '2px' }}>
            Overall attendance is <strong>{overallPercentage}%</strong>. Keep up the consistent schedule!
          </p>
        </div>
      </div>
    );
  }

  const isCritical = overallPercentage < 65 || lowSubjects.some(s => s.percentage < 65);

  return (
    <div
      className="card"
      style={{
        backgroundColor: isCritical ? 'var(--pastel-rose-bg)' : 'var(--pastel-peach-bg)',
        borderColor: isCritical ? 'var(--pastel-rose-border)' : 'var(--pastel-peach-border)'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: lowSubjects.length > 0 ? '16px' : 0 }}>
        <div
          style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            backgroundColor: '#ffffff',
            border: `1px solid ${isCritical ? 'var(--pastel-rose-border)' : 'var(--pastel-peach-border)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isCritical ? 'var(--pastel-rose-text)' : 'var(--pastel-peach-text)',
            flexShrink: 0
          }}
        >
          {isCritical ? <AlertOctagon size={22} /> : <AlertTriangle size={22} />}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ color: isCritical ? 'var(--pastel-rose-text)' : 'var(--pastel-peach-text)', fontSize: '1rem', fontWeight: 800 }}>
              {isCritical ? 'Attendance Critical Alert' : 'Attendance Notice'}
            </h4>
            <span
              className="badge"
              style={{
                backgroundColor: isCritical ? 'var(--pastel-rose-accent)' : 'var(--pastel-peach-accent)',
                color: 'white',
                fontSize: '0.75rem',
                fontWeight: 700
              }}
            >
              Overall: {overallPercentage}%
            </span>
          </div>
          <p style={{ color: 'var(--text-main)', fontSize: '0.86rem', marginTop: '3px', lineHeight: 1.4 }}>
            {isCritical
              ? 'Your attendance has dropped below 65%. Please attend upcoming classes to avoid detention.'
              : 'Your attendance is slightly below the 75% required target. Check the subjects below.'}
          </p>
        </div>
      </div>

      {lowSubjects.length > 0 && (
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: 'var(--radius-md)',
            padding: '14px',
            border: '1px solid var(--border-light)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Subjects Requiring Attention ({lowSubjects.length})
            </span>
            <button
              className="btn btn-ai"
              onClick={() => navigate('/ai-study-buddy')}
              style={{ padding: '5px 12px', fontSize: '0.78rem' }}
            >
              <Bot size={13} /> AI Recovery
            </button>
          </div>

          <div className="table-responsive">
            <table className="klaso-table" style={{ fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Attendance</th>
                  <th>Faculty</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {lowSubjects.map(sub => (
                  <tr key={sub.subject_id}>
                    <td style={{ fontWeight: 600 }}>{sub.subject_code} - {sub.subject_name}</td>
                    <td style={{ fontWeight: 700, color: sub.percentage < 65 ? 'var(--pastel-rose-text)' : 'var(--pastel-peach-text)' }}>
                      {sub.percentage}% ({sub.attended}/{sub.total_classes})
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{sub.faculty_name}</td>
                    <td>
                      <span className={`badge ${sub.percentage < 65 ? 'badge-critical' : 'badge-warning'}`}>
                        {sub.percentage < 65 ? 'Critical' : 'Low'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
