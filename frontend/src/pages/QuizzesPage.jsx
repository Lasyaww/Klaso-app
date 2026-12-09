import React, { useState, useEffect } from 'react';
import { Award, Play, CheckCircle2, Bot, Sparkles } from 'lucide-react';
import { QuizModal } from '../components/QuizModal';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

export const QuizzesPage = () => {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/quizzes')
      .then((res) => setQuizzes(res || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading quizzes and revision assessments...
      </div>
    );
  }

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
                backgroundColor: 'var(--pastel-lavender-bg)',
                border: '1px solid var(--pastel-lavender-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-lavender-text)'
              }}
            >
              <Award size={18} />
            </span>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Practice Quizzes & Assessments
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Verify your comprehension with subject-specific multiple-choice assessments.
          </p>
        </div>

        <button className="btn btn-ai" onClick={() => navigate('/ai-study-buddy')}>
          <Bot size={16} /> Open Missed Class Assistant
        </button>
      </div>

      {/* Quizzes Grid */}
      {quizzes.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            backgroundColor: '#ffffff',
            borderRadius: 'var(--radius-xl)'
          }}
        >
          <Award size={32} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
          <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
            No Standard Quizzes Available
          </h4>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            You can take practice quizzes for your missed classes in the Missed Class Recovery workspace.
          </p>
          <button
            className="btn btn-ai"
            onClick={() => navigate('/ai-study-buddy')}
            style={{ marginTop: '16px', fontSize: '0.84rem' }}
          >
            Go to Recovery Quizzes 🤖
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
          {quizzes.map((q) => (
            <div
              key={q.id}
              className="card card-hover"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-lg)',
                padding: '22px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <span
                    className="badge"
                    style={{
                      backgroundColor: 'var(--pastel-peach-bg)',
                      color: 'var(--pastel-peach-text)',
                      border: '1px solid var(--pastel-peach-border)',
                      fontSize: '0.72rem',
                      fontWeight: 700
                    }}
                  >
                    {q.difficulty} Level
                  </span>
                  {q.attempted && (
                    <span
                      className="badge badge-good"
                      style={{ fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <CheckCircle2 size={12} /> Score: {q.last_score}/{q.total_questions}
                    </span>
                  )}
                </div>

                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {q.title}
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Course: {q.subject_name}
                </p>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-main)', marginTop: '10px' }}>
                  Total Questions: <strong>{q.total_questions} MCQs</strong>
                </div>
              </div>

              <button
                className="btn btn-primary"
                onClick={() => setActiveQuiz(q)}
                style={{ marginTop: '18px', width: '100%', fontSize: '0.85rem' }}
              >
                <Play size={14} /> {q.attempted ? 'Retake Quiz' : 'Start Practice Quiz'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Quiz Modal */}
      {activeQuiz && (
        <QuizModal
          quiz={activeQuiz}
          onClose={() => setActiveQuiz(null)}
          onSuccess={() => {
            api.get('/quizzes').then(res => setQuizzes(res || []));
            setActiveQuiz(null);
          }}
        />
      )}
    </div>
  );
};
