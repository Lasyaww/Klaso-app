import React, { useState } from 'react';
import { Calculator, Target, CheckCircle2, AlertTriangle, Sparkles, TrendingUp } from 'lucide-react';

export const SmartAttendanceCalculator = ({ attendanceData, variant = 'card' }) => {
  const [targetPercentage, setTargetPercentage] = useState(75);
  const [selectedSubjectId, setSelectedSubjectId] = useState('overall');
  const [simulatedAttend, setSimulatedAttend] = useState(0);
  const [simulatedMiss, setSimulatedMiss] = useState(0);

  if (!attendanceData || attendanceData.status === 'No Data') {
    return (
      <div
        className="card"
        style={{
          backgroundColor: 'var(--pastel-blue-bg)',
          borderColor: 'var(--pastel-blue-border)',
          textAlign: 'center',
          padding: '28px'
        }}
      >
        <Calculator size={28} color="var(--pastel-blue-accent)" style={{ margin: '0 auto 8px' }} />
        <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>Smart Attendance Calculator</h4>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px' }}>
          Attendance records will automatically appear here once classes are held.
        </p>
      </div>
    );
  }

  const subjects = attendanceData.subjects || [];

  // Determine current active attended and total
  let currentAttended = 0;
  let currentTotal = 0;
  let activeName = "Overall Attendance";

  if (selectedSubjectId === 'overall') {
    currentAttended = attendanceData.total_attended || 0;
    currentTotal = attendanceData.total_classes || 0;
    activeName = "Overall Attendance";
  } else {
    const subj = subjects.find(s => s.subject_id === Number(selectedSubjectId));
    if (subj) {
      currentAttended = subj.attended || 0;
      currentTotal = subj.total_classes || 0;
      activeName = `${subj.subject_code} - ${subj.subject_name}`;
    }
  }

  const currentPercentage = currentTotal > 0
    ? Math.round((currentAttended / currentTotal) * 1000) / 10
    : 0;

  const targetDecimal = targetPercentage / 100;

  // Real calculations
  let classesNeeded = 0;
  let classesCanMiss = 0;

  if (currentTotal > 0) {
    if (currentPercentage < targetPercentage) {
      // (attended + x) / (total + x) >= target
      // x >= (target * total - attended) / (1 - target)
      const numerator = (targetDecimal * currentTotal) - currentAttended;
      const denominator = 1 - targetDecimal;
      classesNeeded = Math.max(1, Math.ceil(numerator / denominator));
    } else {
      // attended / (total + m) >= target
      // m <= (attended / target) - total
      const maxTotal = currentAttended / targetDecimal;
      classesCanMiss = Math.max(0, Math.floor(maxTotal - currentTotal));
    }
  }

  // Projected attendance with simulation
  const projectedTotal = currentTotal + simulatedAttend + simulatedMiss;
  const projectedAttended = currentAttended + simulatedAttend;
  const projectedPercentage = projectedTotal > 0
    ? Math.round((projectedAttended / projectedTotal) * 1000) / 10
    : currentPercentage;

  const isProjectedGood = projectedPercentage >= targetPercentage;

  return (
    <div
      className="card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border-light)',
        borderRadius: 'var(--radius-xl)',
        padding: '24px'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-lavender-bg)',
                border: '1px solid var(--pastel-lavender-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-lavender-text)'
              }}
            >
              <Calculator size={18} />
            </span>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Smart Attendance Calculator
            </h3>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            Simulate future classes and plan your attendance goals easily.
          </p>
        </div>

        {/* Target Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-light)', marginRight: '2px' }}>
            Target:
          </span>
          {[75, 80, 85].map((pct) => (
            <button
              key={pct}
              onClick={() => setTargetPercentage(pct)}
              style={{
                padding: '4px 10px',
                borderRadius: '14px',
                fontSize: '0.78rem',
                fontWeight: targetPercentage === pct ? 700 : 500,
                border: targetPercentage === pct ? '1px solid var(--primary)' : '1px solid var(--border-light)',
                backgroundColor: targetPercentage === pct ? 'var(--primary-light)' : 'var(--bg-subtle)',
                color: targetPercentage === pct ? 'var(--primary-text)' : 'var(--text-muted)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {/* Subject Filter Dropdown */}
      <div style={{ marginBottom: '16px' }}>
        <select
          value={selectedSubjectId}
          onChange={(e) => {
            setSelectedSubjectId(e.target.value);
            setSimulatedAttend(0);
            setSimulatedMiss(0);
          }}
          className="form-control"
          style={{
            fontSize: '0.86rem',
            padding: '8px 12px',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--bg-canvas)'
          }}
        >
          <option value="overall">📊 Overall Attendance ({attendanceData.overall_percentage}%)</option>
          {subjects.map((s) => (
            <option key={s.subject_id} value={s.subject_id}>
              {s.subject_code} — {s.subject_name} ({s.percentage}%)
            </option>
          ))}
        </select>
      </div>

      {/* Main Analysis Banner */}
      <div
        style={{
          borderRadius: 'var(--radius-lg)',
          padding: '18px',
          backgroundColor: currentPercentage >= targetPercentage ? 'var(--pastel-mint-bg)' : 'var(--pastel-peach-bg)',
          border: `1px solid ${currentPercentage >= targetPercentage ? 'var(--pastel-mint-border)' : 'var(--pastel-peach-border)'}`,
          marginBottom: '20px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: currentPercentage >= targetPercentage ? 'var(--pastel-mint-text)' : 'var(--pastel-peach-text)', textTransform: 'uppercase' }}>
            {currentPercentage >= targetPercentage ? '✅ On Track' : '⚠️ Attention Needed'}
          </span>
          <span style={{ fontSize: '1.25rem', fontWeight: 800, color: currentPercentage >= targetPercentage ? 'var(--pastel-mint-text)' : 'var(--pastel-peach-text)' }}>
            {currentPercentage}% <span style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-muted)' }}>current</span>
          </span>
        </div>

        <p style={{ fontSize: '0.92rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
          {currentPercentage < targetPercentage ? (
            <>
              You are currently below your <strong>{targetPercentage}%</strong> target. You must attend the next{' '}
              <strong style={{ color: 'var(--pastel-peach-text)', textDecoration: 'underline' }}>
                {classesNeeded} consecutive {classesNeeded === 1 ? 'class' : 'classes'}
              </strong>{' '}
              to reach {targetPercentage}%.
            </>
          ) : (
            <>
              You have a comfortable buffer! You can safely miss up to{' '}
              <strong style={{ color: 'var(--pastel-mint-text)', textDecoration: 'underline' }}>
                {classesCanMiss} {classesCanMiss === 1 ? 'class' : 'classes'}
              </strong>{' '}
              without dropping below your {targetPercentage}% requirement.
            </>
          )}
        </p>

        <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          <span>Attended: <strong>{currentAttended}</strong></span>
          <span>Total Held: <strong>{currentTotal}</strong></span>
          <span>Target: <strong>{targetPercentage}%</strong></span>
        </div>
      </div>

      {/* What-If Simulator */}
      <div
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px',
          border: '1px solid var(--border-light)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '12px' }}>
          <TrendingUp size={16} color="var(--primary)" /> Attendance Simulator (What if?)
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
              Attend next classes: <strong style={{ color: 'var(--pastel-mint-text)' }}>+{simulatedAttend}</strong>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3, 5].map((num) => (
                <button
                  key={num}
                  onClick={() => setSimulatedAttend(simulatedAttend === num ? 0 : num)}
                  style={{
                    flex: 1,
                    padding: '5px 0',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: simulatedAttend === num ? 700 : 500,
                    border: simulatedAttend === num ? '1px solid var(--pastel-mint-accent)' : '1px solid var(--border-light)',
                    backgroundColor: simulatedAttend === num ? 'var(--pastel-mint-bg)' : '#ffffff',
                    color: simulatedAttend === num ? 'var(--pastel-mint-text)' : 'var(--text-main)',
                    cursor: 'pointer'
                  }}
                >
                  +{num}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
              Miss next classes: <strong style={{ color: 'var(--pastel-rose-text)' }}>+{simulatedMiss}</strong>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3, 5].map((num) => (
                <button
                  key={num}
                  onClick={() => setSimulatedMiss(simulatedMiss === num ? 0 : num)}
                  style={{
                    flex: 1,
                    padding: '5px 0',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: simulatedMiss === num ? 700 : 500,
                    border: simulatedMiss === num ? '1px solid var(--pastel-rose-accent)' : '1px solid var(--border-light)',
                    backgroundColor: simulatedMiss === num ? 'var(--pastel-rose-bg)' : '#ffffff',
                    color: simulatedMiss === num ? 'var(--pastel-rose-text)' : 'var(--text-main)',
                    cursor: 'pointer'
                  }}
                >
                  +{num}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Simulation Result */}
        {(simulatedAttend > 0 || simulatedMiss > 0) && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: isProjectedGood ? 'var(--pastel-mint-bg)' : 'var(--pastel-rose-bg)',
              border: `1px solid ${isProjectedGood ? 'var(--pastel-mint-border)' : 'var(--pastel-rose-border)'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.84rem'
            }}
          >
            <span style={{ color: isProjectedGood ? 'var(--pastel-mint-text)' : 'var(--pastel-rose-text)', fontWeight: 600 }}>
              Projected Outcome:
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ textDecoration: 'line-through', color: 'var(--text-light)', fontSize: '0.78rem' }}>
                {currentPercentage}%
              </span>
              <span style={{ fontWeight: 800, fontSize: '0.98rem', color: isProjectedGood ? 'var(--pastel-mint-text)' : 'var(--pastel-rose-text)' }}>
                {projectedPercentage}%
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

