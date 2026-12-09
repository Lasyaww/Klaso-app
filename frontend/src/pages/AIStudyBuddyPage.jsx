import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bot, BookOpen, FileText, CheckCircle2, Circle, AlertCircle,
  Download, Eye, EyeOff, RefreshCw, Award, ArrowLeft,
  Calendar, Clock, MapPin, User, ChevronRight, HelpCircle,
  Sparkles, AlertTriangle
} from 'lucide-react';
import api from '../services/api';
import { RecoveryChatbot } from '../components/RecoveryChatbot';

export const AIStudyBuddyPage = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Selected missed class from route state or attendance fetch
  const initialMissed = location.state?.missedClass || null;
  const [allMissedClasses, setAllMissedClasses] = useState([]);
  const [selectedMissedClass, setSelectedMissedClass] = useState(initialMissed);
  const [recoveryData, setRecoveryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // PDF Preview toggle
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  // Practice Quiz State
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(null);

  // Recovery Assistant Chat Drawer toggle
  const [showChatDrawer, setShowChatDrawer] = useState(false);

  // 1. Fetch student's missed classes list
  useEffect(() => {
    api.get('/students/attendance')
      .then((res) => {
        const records = res.missed_records || [];
        setAllMissedClasses(records);
        if (!selectedMissedClass && records.length > 0) {
          setSelectedMissedClass(records[0]);
        }
      })
      .catch((err) => console.error("Error fetching attendance records:", err));
  }, []);

  // 2. Fetch recovery data whenever selected missed class changes
  useEffect(() => {
    if (!selectedMissedClass) {
      setLoading(false);
      return;
    }

    const missedId = selectedMissedClass.id || selectedMissedClass.missed_class_id || selectedMissedClass.attendance_id;
    if (!missedId) return;

    fetchRecovery(missedId);
  }, [selectedMissedClass]);

  const fetchRecovery = (missedId) => {
    setLoading(true);
    setError(null);
    setShowPdfPreview(false);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizScore(null);

    api.get(`/ai/recovery/${missedId}`)
      .then((data) => {
        setRecoveryData(data);
        if (data.error) {
          setError(data.error);
        }
        // If quiz was already completed previously, show score
        if (data.progress?.quiz_score !== null && data.progress?.quiz_score !== undefined) {
          setQuizScore(data.progress.quiz_score);
          setQuizSubmitted(true);
        }
      })
      .catch((err) => {
        setError(err.message || "Failed to load missed class recovery details.");
      })
      .finally(() => setLoading(false));
  };

  // 3. Handle Catch-up Progress Task Toggle
  const handleToggleTask = (taskKey) => {
    if (!recoveryData?.missed_class?.id) return;
    const currentVal = recoveryData.progress?.[taskKey] || false;
    const newVal = !currentVal;

    // Optimistic UI update
    const updatedProgress = {
      ...recoveryData.progress,
      [taskKey]: newVal
    };
    const tasks = [
      updatedProgress.read_notes_completed,
      updatedProgress.review_summary_completed,
      updatedProgress.review_topics_completed,
      updatedProgress.practice_quiz_completed
    ];
    const completedCount = tasks.filter(Boolean).length;
    updatedProgress.completion_percentage = completedCount * 25;

    setRecoveryData(prev => ({
      ...prev,
      progress: updatedProgress
    }));

    // Persist to backend database
    api.put(`/ai/recovery/${recoveryData.missed_class.id}/progress`, {
      [taskKey]: newVal
    }).catch((err) => {
      console.error("Failed to update progress:", err);
      // Revert on error
      fetchRecovery(recoveryData.missed_class.id);
    });
  };

  // 4. Handle Quiz Submission
  const handleSelectQuizOption = (qIdx, optIdx) => {
    if (quizSubmitted) return;
    setQuizAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleSubmitQuiz = () => {
    const questions = recoveryData?.practice_quiz || [];
    if (questions.length === 0) return;

    let score = 0;
    questions.forEach((q, idx) => {
      if (Number(quizAnswers[idx]) === Number(q.correct_option)) {
        score += 1;
      }
    });

    setQuizScore(score);
    setQuizSubmitted(true);

    // Update progress on backend: mark practice_quiz_completed = true and save quiz_score
    if (recoveryData?.missed_class?.id) {
      api.put(`/ai/recovery/${recoveryData.missed_class.id}/progress`, {
        practice_quiz_completed: true,
        quiz_score: score
      })
        .then((res) => {
          setRecoveryData(prev => ({
            ...prev,
            progress: {
              ...prev.progress,
              practice_quiz_completed: true,
              quiz_score: score,
              completion_percentage: res.completion_percentage
            }
          }));
        })
        .catch(err => console.error("Error saving quiz progress:", err));
    }
  };

  const handleRetakeQuiz = () => {
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizScore(null);
  };

  const progress = recoveryData?.progress || {
    read_notes_completed: false,
    review_summary_completed: false,
    review_topics_completed: false,
    practice_quiz_completed: false,
    completion_percentage: 0
  };

  const missedClass = recoveryData?.missed_class || selectedMissedClass;
  const notes = recoveryData?.class_notes;
  const summary = recoveryData?.ai_summary;
  const topics = recoveryData?.key_topics || [];
  const quiz = recoveryData?.practice_quiz || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1100px', margin: '0 auto', width: '100%' }}>
      {/* Top Header Banner */}
      <div className="card" style={{
        background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 50%, #e0f2fe 100%)',
        border: '1px solid rgba(167, 139, 250, 0.25)',
        borderRadius: 'var(--radius-xl)',
        color: 'var(--text-main)',
        padding: '28px 32px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: 'var(--shadow-card)',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div>
          <button
            onClick={() => navigate('/dashboard')}
            style={{
              background: '#ffffff',
              border: '1px solid var(--border-light)',
              color: 'var(--text-main)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: 'var(--radius-full)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              marginBottom: '10px'
            }}
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="badge badge-critical" style={{ fontSize: '0.72rem', textTransform: 'uppercase' }}>
              Academic Recovery
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem', fontWeight: 500 }}>
              Attendance Integration Engine
            </span>
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '6px', color: 'var(--text-main)' }}>
            Klaso AI — Missed Class Recovery Assistant 🤖
          </h1>
          <p style={{ fontSize: '0.92rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            Smart recovery workspace: catch up on official lecture notes, review AI-synthesized summaries, and verify comprehension with practice quizzes.
          </p>
        </div>

        <button
          className="btn btn-ai"
          onClick={() => setShowChatDrawer(!showChatDrawer)}
          style={{ padding: '10px 18px', fontWeight: 700, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Bot size={18} /> {showChatDrawer ? 'Hide Recovery Assistant' : 'Ask Recovery Assistant'}
        </button>
      </div>

      {/* Missed Class Selector (If student has multiple missed classes) */}
      {allMissedClasses.length > 1 && (
        <div className="card" style={{ background: 'white', padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '0.88rem', fontWeight: 700, color: '#334155' }}>
            <Calendar size={16} color="var(--primary)" /> Select a Missed Lecture to Catch Up:
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {allMissedClasses.map((item, idx) => {
              const itemId = item.id || item.missed_class_id || item.attendance_id;
              const isSelected = selectedMissedClass && (selectedMissedClass.id === itemId || selectedMissedClass.attendance_id === item.attendance_id);
              return (
                <button
                  key={idx}
                  onClick={() => setSelectedMissedClass(item)}
                  style={{
                    background: isSelected ? 'var(--primary)' : '#f8fafc',
                    color: isSelected ? 'white' : '#334155',
                    border: isSelected ? '1px solid var(--primary)' : '1px solid #cbd5e1',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>{item.subject_name}</span>
                  <span style={{ opacity: 0.8, fontSize: '0.78rem' }}>({item.date})</span>
                  {item.completion_percentage === 100 && <span>✅</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State: If Student Has No Missed Classes */}
      {allMissedClasses.length === 0 && !selectedMissedClass && !loading && (
        <div className="card" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', textAlign: 'center', padding: '48px 24px' }}>
          <CheckCircle2 size={48} color="#059669" style={{ margin: '0 auto 16px' }} />
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#065f46', marginBottom: '8px' }}>
            No Missed Classes Detected! 🎉
          </h2>
          <p style={{ color: '#047857', maxWidth: '500px', margin: '0 auto 18px', fontSize: '0.95rem' }}>
            You haven't been marked absent for any lectures. Whenever an absence is recorded by your faculty, your academic recovery materials and quizzes will appear right here!
          </p>
          <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>
            Return to Dashboard
          </button>
        </div>
      )}

      {/* Main Recovery Content Container */}
      {(selectedMissedClass || recoveryData) && (
        <>
          {/* Lecture Metadata Card */}
          <div className="card" style={{
            background: 'white',
            borderLeft: '5px solid #ef4444',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span className="badge badge-critical">🔴 Absent Attendance Finalized</span>
                  <span className="badge" style={{ background: '#eff6ff', color: 'var(--primary)', fontWeight: 600 }}>
                    {missedClass?.subject_code || 'SUBJ'}
                  </span>
                </div>
                <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a' }}>
                  {missedClass?.subject_name}
                </h2>
                <h4 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--primary)', marginTop: '2px' }}>
                  Lecture Topic: {missedClass?.lecture_topic || notes?.title || 'Core Syllabus Concepts'}
                </h4>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Faculty In-Charge</div>
                <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                  {missedClass?.faculty_name || 'Prof. Faculty'}
                </div>
              </div>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-light)',
              fontSize: '0.88rem',
              color: '#475569'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Calendar size={16} color="var(--primary)" />
                <span>Lecture Date: <strong>{missedClass?.date || missedClass?.lecture_date}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="var(--primary)" />
                <span>Scheduled Time: <strong>{missedClass?.time || missedClass?.lecture_time}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={16} color="#ef4444" />
                <span>Classroom: <strong>{missedClass?.room_number || 'Room 204'} ({missedClass?.block || 'Block B'})</strong></span>
              </div>
            </div>
          </div>

          {/* Section E: CATCH-UP PROGRESS TRACKER */}
          <div className="card" style={{ background: '#f8fafc', border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Award size={20} color="var(--primary)" /> Catch-Up Progress Tracker
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                  Complete the 4 academic milestones below to recover this missed lecture. Progress is automatically saved.
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '1.4rem', fontWeight: 800, color: progress.completion_percentage === 100 ? '#059669' : 'var(--primary)' }}>
                  {progress.completion_percentage}%
                </span>
                <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>
                  {progress.completion_percentage === 100 ? '🎉 Fully Recovered!' : 'Completed'}
                </span>
              </div>
            </div>

            {/* Progress Bar */}
            <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '6px', overflow: 'hidden', marginBottom: '16px' }}>
              <div style={{
                width: `${progress.completion_percentage}%`,
                height: '100%',
                background: progress.completion_percentage === 100
                  ? 'linear-gradient(90deg, #10b981, #059669)'
                  : 'linear-gradient(90deg, #3b82f6, #1d4ed8)',
                borderRadius: '6px',
                transition: 'width 0.4s ease'
              }} />
            </div>

            {/* 4 Interactive Tasks */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
              {[
                { key: 'read_notes_completed', label: '1. Read Class Notes', done: progress.read_notes_completed },
                { key: 'review_summary_completed', label: '2. Review AI Summary', done: progress.review_summary_completed },
                { key: 'review_topics_completed', label: '3. Review Key Topics', done: progress.review_topics_completed },
                { key: 'practice_quiz_completed', label: '4. Complete Practice Quiz', done: progress.practice_quiz_completed }
              ].map((task) => (
                <div
                  key={task.key}
                  onClick={() => handleToggleTask(task.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: '8px',
                    background: task.done ? '#ecfdf5' : 'white',
                    border: task.done ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
                    cursor: 'pointer',
                    userSelect: 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {task.done ? (
                    <CheckCircle2 size={20} color="#059669" />
                  ) : (
                    <Circle size={20} color="#94a3b8" />
                  )}
                  <span style={{
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: task.done ? '#065f46' : '#334155',
                    textDecoration: task.done ? 'line-through' : 'none'
                  }}>
                    {task.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Loading state indicator */}
          {loading && (
            <div className="card" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 10px' }} />
              <div>Connecting to Klaso AI Assistant and retrieving lecture materials...</div>
            </div>
          )}

          {/* Offline/Error State with Retry */}
          {error && !loading && (
            <div className="card" style={{ background: '#fff1f2', border: '1px solid #fecdd3', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#be123c', fontWeight: 700, marginBottom: '6px' }}>
                <AlertTriangle size={20} /> AI Service Notification
              </div>
              <p style={{ fontSize: '0.9rem', color: '#9f1239' }}>{error}</p>
              <button
                className="btn btn-outline"
                onClick={() => fetchRecovery(selectedMissedClass?.id || selectedMissedClass?.missed_class_id || selectedMissedClass?.attendance_id)}
                style={{ marginTop: '12px', fontSize: '0.85rem' }}
              >
                <RefreshCw size={14} /> Retry Generating AI Content
              </button>
            </div>
          )}

          {/* Section A: CLASS NOTES */}
          <div className="card" style={{ background: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={20} color="var(--primary)" /> Section A: Official Class Notes
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                  Faculty-uploaded lecture notes for this course session.
                </p>
              </div>

              {notes?.file_url && (
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowPdfPreview(!showPdfPreview)}
                    style={{ fontSize: '0.85rem' }}
                  >
                    {showPdfPreview ? <EyeOff size={15} /> : <Eye size={15} />}
                    {showPdfPreview ? 'Hide PDF Viewer' : 'Preview PDF Notes'}
                  </button>
                  <a
                    href={notes.file_url}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                    style={{ fontSize: '0.85rem', textDecoration: 'none' }}
                  >
                    <Download size={15} /> Download PDF
                  </a>
                </div>
              )}
            </div>

            {notes ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                    {notes.title}
                  </h4>
                  <p style={{ fontSize: '0.9rem', color: '#475569', marginTop: '4px', whiteSpace: 'pre-wrap' }}>
                    {notes.description || 'Comprehensive class notes covering theoretical models, practical derivations, and exam preparation.'}
                  </p>
                  <div style={{ display: 'flex', gap: '16px', fontSize: '0.8rem', color: '#64748b', marginTop: '10px' }}>
                    <span>Uploaded by: <strong>{notes.faculty_name}</strong></span>
                    {notes.created_at && <span>Date: <strong>{notes.created_at}</strong></span>}
                  </div>
                </div>

                {/* In-Browser PDF Preview */}
                {showPdfPreview && notes.file_url && (
                  <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden', height: '520px', background: '#f1f5f9' }}>
                    <iframe
                      src={notes.file_url}
                      title="Class Notes PDF Preview"
                      width="100%"
                      height="100%"
                      style={{ border: 'none' }}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div style={{ padding: '28px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b' }}>
                <AlertCircle size={28} color="#94a3b8" style={{ margin: '0 auto 8px' }} />
                <p style={{ fontSize: '0.95rem', fontWeight: 500 }}>
                  No study materials have been uploaded for this class yet. Please check back later.
                </p>
              </div>
            )}
          </div>

          {/* Section B: AI LECTURE SUMMARY */}
          <div className="card" style={{ background: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={20} color="#7c3aed" /> Section B: AI Lecture Summary
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                  Synthesized directly from the faculty lecture material by Groq AI.
                </p>
              </div>
              <span className="badge" style={{ background: '#f3e8ff', color: '#7c3aed', fontWeight: 600 }}>
                Groq LLM Powered
              </span>
            </div>

            {summary ? (
              <div style={{
                background: '#faf5ff',
                border: '1px solid #e9d5ff',
                borderRadius: '8px',
                padding: '20px',
                lineHeight: 1.7,
                fontSize: '0.95rem',
                color: '#334155',
                whiteSpace: 'pre-wrap'
              }}>
                {summary}
              </div>
            ) : notes ? (
              <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                <RefreshCw className="animate-spin" size={20} style={{ margin: '0 auto 8px' }} />
                <div>Generating easy-to-understand lecture summary from uploaded document...</div>
              </div>
            ) : (
              <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b' }}>
                No study materials have been uploaded for this class yet. Please check back later.
              </div>
            )}
          </div>

          {/* Section C: KEY TOPICS COVERED */}
          <div className="card" style={{ background: 'white' }}>
            <div style={{ marginBottom: '14px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <BookOpen size={20} color="#0284c7" /> Section C: Key Topics Covered
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                Core concepts and fundamental learning milestones extracted from this lecture.
              </p>
            </div>

            {topics.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
                {topics.map((t, idx) => (
                  <div key={idx} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '14px 16px',
                    borderRadius: '8px',
                    background: '#f0f9ff',
                    border: '1px solid #bae6fd'
                  }}>
                    <span style={{
                      background: 'var(--primary)',
                      color: 'white',
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      flexShrink: 0
                    }}>
                      {idx + 1}
                    </span>
                    <span style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0369a1' }}>
                      {t}
                    </span>
                  </div>
                ))}
              </div>
            ) : notes ? (
              <div style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>
                Analyzing topics from lecture notes...
              </div>
            ) : (
              <div style={{ padding: '20px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b' }}>
                No study materials have been uploaded for this class yet. Please check back later.
              </div>
            )}
          </div>

          {/* Section D: PRACTICE QUIZ (5 MCQs) */}
          <div className="card" style={{ background: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Award size={20} color="#f59e0b" /> Section D: Practice Quiz (5 Questions)
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
                  Verify your comprehension with five questions generated from the uploaded lecture material.
                </p>
              </div>

              {quizSubmitted && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    padding: '6px 14px',
                    borderRadius: '20px',
                    background: quizScore >= 4 ? '#ecfdf5' : quizScore >= 3 ? '#fef3c7' : '#fee2e2',
                    color: quizScore >= 4 ? '#059669' : quizScore >= 3 ? '#b45309' : '#dc2626',
                    fontWeight: 700,
                    fontSize: '0.95rem'
                  }}>
                    Your Score: {quizScore} / {quiz.length || 5} ({Math.round(((quizScore || 0) / (quiz.length || 5)) * 100)}%)
                  </div>
                  <button className="btn btn-secondary" onClick={handleRetakeQuiz} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
                    Retake Quiz
                  </button>
                </div>
              )}
            </div>

            {quiz.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {quiz.map((q, qIdx) => {
                  const userChoice = quizAnswers[qIdx];
                  const hasAnswered = userChoice !== undefined;
                  const isCorrect = Number(userChoice) === Number(q.correct_option);

                  return (
                    <div key={qIdx} style={{
                      padding: '18px',
                      borderRadius: '8px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0'
                    }}>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', marginBottom: '12px' }}>
                        <span style={{ color: 'var(--primary)', marginRight: '6px' }}>Q{qIdx + 1}.</span> {q.question}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '8px', marginBottom: '12px' }}>
                        {q.options.map((opt, optIdx) => {
                          const isOptionSelected = Number(userChoice) === optIdx;
                          const isCorrectOption = Number(q.correct_option) === optIdx;

                          let bg = 'white';
                          let border = '#cbd5e1';
                          let color = '#334155';

                          if (quizSubmitted) {
                            if (isCorrectOption) {
                              bg = '#ecfdf5';
                              border = '#10b981';
                              color = '#065f46';
                            } else if (isOptionSelected && !isCorrectOption) {
                              bg = '#fef2f2';
                              border = '#ef4444';
                              color = '#991b1b';
                            }
                          } else if (isOptionSelected) {
                            bg = 'rgba(37, 99, 235, 0.08)';
                            border = 'var(--primary)';
                            color = 'var(--primary)';
                          }

                          return (
                            <button
                              key={optIdx}
                              onClick={() => handleSelectQuizOption(qIdx, optIdx)}
                              disabled={quizSubmitted}
                              style={{
                                textAlign: 'left',
                                padding: '10px 14px',
                                borderRadius: '6px',
                                border: `1px solid ${border}`,
                                background: bg,
                                color: color,
                                fontSize: '0.88rem',
                                fontWeight: isOptionSelected || (quizSubmitted && isCorrectOption) ? 600 : 400,
                                cursor: quizSubmitted ? 'default' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <span style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                border: `1px solid ${border}`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.75rem',
                                flexShrink: 0
                              }}>
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Explanation Reveal After Submission */}
                      {quizSubmitted && (
                        <div style={{
                          padding: '12px',
                          borderRadius: '6px',
                          background: isCorrect ? '#ecfdf5' : '#fef2f2',
                          border: isCorrect ? '1px solid #a7f3d0' : '1px solid #fecaca',
                          fontSize: '0.85rem',
                          color: isCorrect ? '#065f46' : '#991b1b'
                        }}>
                          <strong>{isCorrect ? '✅ Correct!' : '❌ Incorrect.'}</strong> {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}

                {!quizSubmitted && (
                  <button
                    className="btn btn-primary"
                    onClick={handleSubmitQuiz}
                    disabled={Object.keys(quizAnswers).length < quiz.length}
                    style={{ alignSelf: 'flex-start', padding: '10px 24px', fontSize: '0.92rem' }}
                  >
                    Submit Practice Quiz & Record Progress
                  </button>
                )}
              </div>
            ) : notes ? (
              <div style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                <RefreshCw className="animate-spin" size={18} style={{ margin: '0 auto 8px' }} />
                <div>Generating 5 practice questions from the lecture material...</div>
              </div>
            ) : (
              <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b' }}>
                No study materials have been uploaded for this class yet. Please check back later.
              </div>
            )}
          </div>
        </>
      )}

      {/* Klaso AI – Missed Class Recovery Assistant Chatbot */}
      <RecoveryChatbot
        isOpen={showChatDrawer}
        onClose={() => setShowChatDrawer(false)}
        missedClass={missedClass}
        subjectId={missedClass?.subject_id}
        subjectName={missedClass?.subject_name}
        lectureTopic={missedClass?.lecture_topic}
      />
    </div>
  );
};
