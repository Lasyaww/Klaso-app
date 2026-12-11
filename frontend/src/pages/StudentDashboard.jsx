import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LowAttendanceBanner } from '../components/LowAttendanceBanner';
import { MissedClassCard } from '../components/MissedClassCard';
import { SmartAttendanceCalculator } from '../components/SmartAttendanceCalculator';
import {
  Calendar, Clock, MapPin, Bot, BookOpen, Award, UserCheck,
  Sparkles, CheckCircle2, ArrowRight, AlertCircle, Library, Calculator, BarChart3
} from 'lucide-react';
import api from '../services/api';

export const StudentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [attendanceData, setAttendanceData] = useState(null);
  const [todayClasses, setTodayClasses] = useState([]);
  const [rotationSchedule, setRotationSchedule] = useState(null);
  const [loading, setLoading] = useState(true);

  const today = new Date();
  const getOrdinalSuffix = (d) => {
    if (d > 3 && d < 21) return 'th';
    switch (d % 10) {
      case 1: return "st";
      case 2: return "nd";
      case 3: return "rd";
      default: return "th";
    }
  };
  const dayName = today.toLocaleDateString('en-GB', { weekday: 'long' });
  const day = today.getDate();
  const monthName = today.toLocaleDateString('en-GB', { month: 'short' });
  const year = today.getFullYear();
  const todayFormatted = `${dayName}, ${day}${getOrdinalSuffix(day)} ${monthName} ${year}`;

  useEffect(() => {
    Promise.all([
      api.get('/students/attendance'),
      api.get('/students/today-classes'),
      api.get('/students/rotation-schedule').catch(() => null)
    ])
      .then(([attendanceRes, todayRes, rotRes]) => {
        setAttendanceData(attendanceRes);
        setTodayClasses(todayRes || []);
        setRotationSchedule(rotRes);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading your student dashboard...
      </div>
    );
  }

  const overallPct = attendanceData?.overall_percentage ?? 0;
  const status = attendanceData?.status || 'No Data';
  const missedClasses = attendanceData?.missed_records || [];

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Aesthetic Pastel Welcome Card */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #f5f3ff 0%, #e0f2fe 60%, #ede9fe 100%)',
          border: '1px solid rgba(167, 139, 250, 0.25)',
          borderRadius: 'var(--radius-xl)',
          padding: '28px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '18px',
          boxShadow: 'var(--shadow-card)'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: '#6d28d9', fontWeight: 600, marginBottom: '6px' }}>
            <Calendar size={15} /> {todayFormatted}
            {user?.department && (
              <>
                <span style={{ color: '#c4b5fd' }}>•</span>
                <span>{user.department}</span>
              </>
            )}
          </div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {getGreeting()}, {user?.full_name?.split(' ')[0] || 'Student'} 👋
          </h2>
          <p style={{ fontSize: '0.94rem', color: 'var(--text-muted)', marginTop: '4px', maxWidth: '520px' }}>
            Ready for your lectures today? Track your attendance threshold, check room locations, and catch up on missed content.
          </p>
        </div>

        <button
          className="btn btn-ai"
          onClick={() => navigate('/ai-study-buddy')}
          style={{ padding: '12px 22px', fontSize: '0.92rem', borderRadius: 'var(--radius-lg)' }}
        >
          <Bot size={18} /> Open Missed Class Recovery 🤖
        </button>
      </div>

      {/* Modern Pastel Quick Actions */}
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px' }}>
          Quick Shortcuts
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          <div
            className="card card-hover"
            onClick={() => navigate('/timetable')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-blue-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-blue-text)',
                flexShrink: 0
              }}
            >
              <Clock size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>Timetable</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Room locator</div>
            </div>
          </div>

          <div
            className="card card-hover"
            onClick={() => navigate('/attendance')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-mint-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-mint-text)',
                flexShrink: 0
              }}
            >
              <UserCheck size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>Attendance</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Subject breakdown</div>
            </div>
          </div>

          <div
            className="card card-hover"
            onClick={() => navigate('/ai-study-buddy')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-lavender-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-lavender-text)',
                flexShrink: 0
              }}
            >
              <Bot size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>AI Recovery</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Catch up on lectures</div>
            </div>
          </div>

          <div
            className="card card-hover"
            onClick={() => navigate('/notes')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-butter-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-butter-text)',
                flexShrink: 0
              }}
            >
              <BookOpen size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>Class Notes</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>PDFs & Slides</div>
            </div>
          </div>

          <div
            className="card card-hover"
            onClick={() => navigate('/results')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-peach-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-peach-text)',
                flexShrink: 0
              }}
            >
              <BarChart3 size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>Results</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Assessment marks</div>
            </div>
          </div>

          <div
            className="card card-hover"
            onClick={() => navigate('/semesters')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)'
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'var(--pastel-peach-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-peach-text)',
                flexShrink: 0
              }}
            >
              <Library size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>Semesters</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Curriculum catalog</div>
            </div>
          </div>
        </div>
      </div>

      {/* Attendance Overview & Low Attendance Alert */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {/* Attendance Circle Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: '#ffffff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>Attendance Status</h3>
            <span className={`badge ${status === 'Good' ? 'badge-good' : status === 'Warning' ? 'badge-warning' : status === 'No Data' ? 'badge-neutral' : 'badge-critical'}`}>
              {status === 'Good' ? 'On Track' : status === 'Warning' ? 'Caution' : status === 'No Data' ? 'No Data' : 'Critical'}
            </span>
          </div>

          {/* Progress Circular Display with Pastel Conic Gradient */}
          <div style={{ textAlign: 'center', margin: '22px 0' }}>
            <div
              style={{
                width: '136px',
                height: '136px',
                borderRadius: '50%',
                background: `conic-gradient(${overallPct >= 75 ? 'var(--pastel-mint-accent)' : overallPct >= 65 ? 'var(--pastel-peach-accent)' : 'var(--pastel-rose-accent)'} ${overallPct * 3.6}deg, #f1f0ea 0deg)`,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '12px',
                boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.06)'
              }}
            >
              <div
                style={{
                  width: '112px',
                  height: '112px',
                  borderRadius: '50%',
                  background: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: 'var(--shadow-subtle)'
                }}
              >
                <span style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>
                  {status === 'No Data' ? 'N/A' : `${overallPct}%`}
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-light)', fontWeight: 600, textTransform: 'uppercase', marginTop: '3px' }}>
                  Overall
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.82rem', textAlign: 'center' }}>
            <div style={{ backgroundColor: 'var(--pastel-mint-bg)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--pastel-mint-border)' }}>
              <div style={{ color: 'var(--pastel-mint-text)', fontSize: '0.74rem', fontWeight: 600 }}>Attended Classes</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--pastel-mint-text)', marginTop: '2px' }}>
                {attendanceData?.total_attended || 0}
              </div>
            </div>
            <div style={{ backgroundColor: 'var(--pastel-rose-bg)', padding: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--pastel-rose-border)' }}>
              <div style={{ color: 'var(--pastel-rose-text)', fontSize: '0.74rem', fontWeight: 600 }}>Missed Classes</div>
              <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--pastel-rose-text)', marginTop: '2px' }}>
                {attendanceData?.total_missed || 0}
              </div>
            </div>
          </div>
        </div>

        {/* Low Attendance Warning Banner */}
        <LowAttendanceBanner
          overallPercentage={overallPct}
          lowSubjects={attendanceData?.low_subjects || []}
          status={status}
        />
      </div>

      {/* Integrated Smart Attendance Calculator Widget */}
      <SmartAttendanceCalculator attendanceData={attendanceData} />

      {/* Today's Classes & Locations (A/B & C/D Slot Rotation) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Today's Scheduled Classes 📍
              {rotationSchedule?.today && (
                <span
                  className="badge"
                  style={{
                    backgroundColor: rotationSchedule.today.is_instructional ? 'var(--pastel-lavender-bg)' : 'var(--pastel-butter-bg)',
                    color: rotationSchedule.today.is_instructional ? 'var(--pastel-lavender-text)' : 'var(--pastel-butter-text)',
                    fontSize: '0.74rem'
                  }}
                >
                  {rotationSchedule.today.label}
                </span>
              )}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {rotationSchedule?.next_day
                ? `Next instructional day (${rotationSchedule.next_day.day_name}, ${rotationSchedule.next_day.date}): ${rotationSchedule.next_day.label}`
                : `Classes scheduled for ${dayName}. Check room numbers and building blocks.`}
            </p>
          </div>
          <button
            className="btn btn-secondary"
            onClick={() => navigate('/timetable')}
            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
          >
            Weekly Timetable →
          </button>
        </div>

        {todayClasses.length === 0 ? (
          <div
            className="card"
            style={{
              textAlign: 'center',
              padding: '36px 20px',
              backgroundColor: '#ffffff',
              borderRadius: 'var(--radius-lg)'
            }}
          >
            <Clock size={28} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
            <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
              No Classes Scheduled for Today
            </h4>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '3px' }}>
              You have no active lectures scheduled for {dayName}. Review your notes or explore the weekly schedule.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {todayClasses.map((c) => (
              <div
                key={c.id}
                className="card card-hover"
                style={{
                  borderLeft: '4px solid var(--primary)',
                  backgroundColor: '#ffffff',
                  padding: '20px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--primary-light)',
                        color: 'var(--primary-text)',
                        fontSize: '0.72rem',
                        fontWeight: 700
                      }}
                    >
                      {c.slot && <span style={{ marginRight: '6px' }}>Slot {c.slot} •</span>}
                      {c.subject_code}
                    </span>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '6px' }}>
                      {c.subject_name}
                    </h4>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Prof: {c.faculty_name}
                    </p>
                  </div>
                  <span
                    className="badge"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-light)',
                      color: 'var(--text-main)',
                      fontSize: '0.74rem'
                    }}
                  >
                    {c.start_time} - {c.end_time}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: '16px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--border-light)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    color: 'var(--text-main)',
                    fontSize: '0.86rem',
                    fontWeight: 600
                  }}
                >
                  <MapPin size={16} color="var(--pastel-rose-accent)" />
                  <span>{c.block} — {c.room_number}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: 400 }}>
                    ({c.building_name})
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Missed Classes Recovery Section */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              Missed Lectures & Recovery ({missedClasses.length})
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Catch up on lecture notes, AI summaries, and practice quizzes for classes you missed.
            </p>
          </div>
          {missedClasses.length > 0 && (
            <button
              className="btn btn-ai"
              onClick={() => navigate('/ai-study-buddy')}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              Open Recovery Assistant
            </button>
          )}
        </div>

        {missedClasses.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {missedClasses.map((mc) => (
              <MissedClassCard key={mc.attendance_id || mc.id} missedClass={mc} />
            ))}
          </div>
        ) : (
          <div
            className="card"
            style={{
              backgroundColor: 'var(--pastel-mint-bg)',
              borderColor: 'var(--pastel-mint-border)',
              textAlign: 'center',
              padding: '36px 20px',
              borderRadius: 'var(--radius-lg)'
            }}
          >
            <CheckCircle2 size={32} color="var(--pastel-mint-accent)" style={{ margin: '0 auto 8px' }} />
            <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--pastel-mint-text)' }}>
              Great Job! No Missed Classes
            </h4>
            <p style={{ color: 'var(--text-main)', fontSize: '0.86rem', marginTop: '3px' }}>
              You haven't missed any lectures. Your attendance is in great standing!
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
