import React from 'react';
import { Calendar, Clock, MapPin, Bot, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const MissedClassCard = ({ missedClass }) => {
  const navigate = useNavigate();

  const handleOpenAIHelp = () => {
    navigate('/ai-study-buddy', { state: { missedClass } });
  };

  const isRecovered = (missedClass.completion_percentage ?? 0) === 100;

  return (
    <div
      className="card"
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border-light)',
        borderLeft: isRecovered ? '4px solid var(--pastel-mint-accent)' : '4px solid var(--pastel-rose-accent)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '14px',
        transition: 'all 0.18s ease'
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
          <span
            className="badge"
            style={{
              backgroundColor: isRecovered ? 'var(--pastel-mint-bg)' : 'var(--pastel-rose-bg)',
              color: isRecovered ? 'var(--pastel-mint-text)' : 'var(--pastel-rose-text)',
              border: `1px solid ${isRecovered ? 'var(--pastel-mint-border)' : 'var(--pastel-rose-border)'}`,
              fontSize: '0.72rem',
              fontWeight: 700,
              textTransform: 'uppercase'
            }}
          >
            {isRecovered ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
            {isRecovered ? 'Recovered' : 'Absent'}
          </span>

          {(missedClass.completion_percentage ?? 0) > 0 && (
            <span
              className="badge"
              style={{
                backgroundColor: isRecovered ? 'var(--pastel-mint-bg)' : 'var(--pastel-blue-bg)',
                color: isRecovered ? 'var(--pastel-mint-text)' : 'var(--pastel-blue-text)',
                border: `1px solid ${isRecovered ? 'var(--pastel-mint-border)' : 'var(--pastel-blue-border)'}`,
                fontSize: '0.72rem',
                fontWeight: 700
              }}
            >
              {missedClass.completion_percentage}% Catch-Up
            </span>
          )}
        </div>

        <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
          {missedClass.subject_name}
        </h4>
        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-light)', marginTop: '1px' }}>
          {missedClass.subject_code} • Prof. {missedClass.faculty_name}
        </div>

        {missedClass.lecture_topic && (
          <div
            style={{
              marginTop: '10px',
              padding: '6px 10px',
              borderRadius: '8px',
              backgroundColor: 'var(--pastel-lavender-bg)',
              border: '1px solid var(--pastel-lavender-border)',
              fontSize: '0.78rem',
              color: 'var(--pastel-lavender-text)',
              fontWeight: 600
            }}
          >
            Topic: {missedClass.lecture_topic}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Calendar size={14} color="var(--text-light)" />
          <span>{missedClass.date}</span>
          <span style={{ color: 'var(--border-light)' }}>•</span>
          <Clock size={14} color="var(--text-light)" />
          <span>{missedClass.time}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <MapPin size={14} color="var(--pastel-rose-accent)" />
          <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
            {missedClass.block} — {missedClass.room_number}
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>({missedClass.building_name})</span>
        </div>
      </div>

      <button
        className="btn btn-ai"
        onClick={handleOpenAIHelp}
        style={{
          width: '100%',
          padding: '9px 14px',
          fontSize: '0.84rem',
          borderRadius: 'var(--radius-md)'
        }}
      >
        <Bot size={15} /> {isRecovered ? 'Review AI Study Materials' : 'Catch Up With AI 🤖'}
      </button>
    </div>
  );
};
