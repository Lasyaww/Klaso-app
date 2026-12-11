import React, { useState, useEffect } from 'react';
import { Clock, MapPin, Calendar, User, Sparkles, BookOpen, Layers } from 'lucide-react';
import api from '../services/api';

export const TimetablePage = () => {
  const [timetable, setTimetable] = useState({});
  const [rotationSchedule, setRotationSchedule] = useState(null);
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Detect today's day of week
  const todayDayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const initialDay = days.includes(todayDayName) ? todayDayName : 'Monday';

  const [activeDay, setActiveDay] = useState(initialDay);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/students/timetable'),
      api.get('/students/rotation-schedule').catch(() => null)
    ])
      .then(([ttRes, rotRes]) => {
        setTimetable(ttRes || {});
        setRotationSchedule(rotRes);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading academic timetable...
      </div>
    );
  }

  const activeClasses = timetable[activeDay] || [];

  // Subject pastel palette mapping for visual differentiation
  const getSubjectColorStyle = (index) => {
    const palette = [
      { bg: 'var(--pastel-blue-bg)', border: 'var(--pastel-blue-border)', text: 'var(--pastel-blue-text)', accent: '#38bdf8' },
      { bg: 'var(--pastel-lavender-bg)', border: 'var(--pastel-lavender-border)', text: 'var(--pastel-lavender-text)', accent: '#a78bfa' },
      { bg: 'var(--pastel-mint-bg)', border: 'var(--pastel-mint-border)', text: 'var(--pastel-mint-text)', accent: '#4ade80' },
      { bg: 'var(--pastel-peach-bg)', border: 'var(--pastel-peach-border)', text: 'var(--pastel-peach-text)', accent: '#fb923c' },
      { bg: 'var(--pastel-butter-bg)', border: 'var(--pastel-butter-border)', text: 'var(--pastel-butter-text)', accent: '#facc15' },
    ];
    return palette[index % palette.length];
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Page Title & Context Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-blue-bg)',
                border: '1px solid var(--pastel-blue-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-blue-text)'
              }}
            >
              <Calendar size={18} />
            </span>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Class Timetable & Room Guide
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Weekly course schedule with verified classroom blocks, lecture times, and faculty.
          </p>
        </div>

        {/* Current Day Pill */}
        <div
          style={{
            backgroundColor: 'var(--pastel-lavender-bg)',
            border: '1px solid var(--pastel-lavender-border)',
            padding: '6px 14px',
            borderRadius: 'var(--radius-full)',
            fontSize: '0.82rem',
            fontWeight: 600,
            color: 'var(--pastel-lavender-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <Sparkles size={14} /> Today: <strong>{todayDayName}</strong>
          {rotationSchedule?.today && <span>({rotationSchedule.today.label})</span>}
        </div>
      </div>

      {/* A/B & C/D Slot Rotation Overview */}
      {rotationSchedule && (
        <div className="card" style={{ backgroundColor: '#ffffff', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                A/B & C/D Alternating Slot Rotation
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Next Instructional Day ({rotationSchedule.next_day?.day_name}, {rotationSchedule.next_day?.date}):{' '}
                <strong>{rotationSchedule.next_day?.label}</strong>
              </p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            {(rotationSchedule.slot_assignments || []).map((sa) => {
              const isTodaySlot = (rotationSchedule.today?.active_slots || []).includes(sa.slot);
              return (
                <div
                  key={sa.slot}
                  style={{
                    padding: '12px',
                    borderRadius: '12px',
                    border: isTodaySlot ? '2px solid var(--primary)' : '1px solid var(--border-light)',
                    backgroundColor: isTodaySlot ? 'var(--primary-light)' : '#f8fafc'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.86rem' }}>Slot {sa.slot}</span>
                    {isTodaySlot && <span className="badge badge-good" style={{ fontSize: '0.68rem' }}>Active Today</span>}
                  </div>
                  {sa.session ? (
                    <>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                        {sa.session.subject_code} — {sa.session.subject_name}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {sa.session.start_time} - {sa.session.end_time} • {sa.session.faculty_name}
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Not assigned yet</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Weekday Selector Pill Bar */}
      <div
        className="card"
        style={{
          padding: '10px 14px',
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          backgroundColor: '#ffffff',
          borderRadius: 'var(--radius-xl)'
        }}
      >
        {days.map((day) => {
          const isSelected = activeDay === day;
          const isToday = todayDayName === day;
          const classCount = (timetable[day] || []).length;

          return (
            <button
              key={day}
              onClick={() => setActiveDay(day)}
              style={{
                flex: 1,
                minWidth: '110px',
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                border: isSelected
                  ? '1px solid var(--primary)'
                  : isToday
                  ? '1px solid var(--pastel-mint-border)'
                  : '1px solid transparent',
                backgroundColor: isSelected
                  ? 'var(--primary-light)'
                  : isToday
                  ? 'var(--pastel-mint-bg)'
                  : 'transparent',
                color: isSelected
                  ? 'var(--primary-text)'
                  : isToday
                  ? 'var(--pastel-mint-text)'
                  : 'var(--text-main)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.16s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.88rem', fontWeight: isSelected || isToday ? 700 : 500 }}>
                  {day}
                </span>
                {isToday && (
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--pastel-mint-accent)'
                    }}
                  />
                )}
              </div>
              <span style={{ fontSize: '0.72rem', color: isSelected ? 'var(--primary-text)' : 'var(--text-light)', fontWeight: 500 }}>
                {classCount} {classCount === 1 ? 'class' : 'classes'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Day Schedule Timeline View */}
      {activeClasses.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '48px 24px',
            backgroundColor: '#ffffff',
            borderRadius: 'var(--radius-xl)'
          }}
        >
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '50%',
              backgroundColor: 'var(--pastel-mint-bg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
              color: 'var(--pastel-mint-text)'
            }}
          >
            <BookOpen size={26} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
            No Scheduled Lectures on {activeDay}
          </h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '4px', maxWidth: '420px', margin: '4px auto 0' }}>
            You have no classes today. A great opportunity to review notes, catch up on missed sessions, or complete practice quizzes!
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {activeClasses.map((c, idx) => {
            const colorTheme = getSubjectColorStyle(idx);
            return (
              <div
                key={c.id || idx}
                className="card card-hover responsive-timetable-row"
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid var(--border-light)',
                  borderLeft: `4px solid ${colorTheme.accent}`,
                  borderRadius: 'var(--radius-lg)',
                  padding: '20px 24px'
                }}
              >
                {/* Time Spine Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    <Clock size={16} color="var(--primary)" />
                    <span>{c.start_time} — {c.end_time}</span>
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', paddingLeft: '22px' }}>
                    Lecture Session
                  </span>
                </div>

                {/* Subject & Instructor Details */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: colorTheme.bg,
                        color: colorTheme.text,
                        border: `1px solid ${colorTheme.border}`,
                        fontSize: '0.72rem',
                        fontWeight: 700
                      }}
                    >
                      {c.subject_code}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                      Prof. {c.faculty_name}
                    </span>
                  </div>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {c.subject_name}
                  </h4>
                </div>

                {/* Classroom Location Pill */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1px solid var(--border-light)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    textAlign: 'right'
                  }}
                >
                  <MapPin size={18} color="var(--pastel-rose-accent)" />
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)' }}>
                      {c.room}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {c.building}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
