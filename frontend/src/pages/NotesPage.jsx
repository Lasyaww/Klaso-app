import React, { useState, useEffect } from 'react';
import { BookOpen, FileText, Download, Sparkles, Bot, Calendar, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

export const NotesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStudent = user?.role === 'student';
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/notes')
      .then((res) => setNotes(res || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading lecture notes and materials...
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
                backgroundColor: 'var(--pastel-butter-bg)',
                border: '1px solid var(--pastel-butter-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--pastel-butter-text)'
              }}
            >
              <BookOpen size={18} />
            </span>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Course Notes & Study Materials
            </h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Faculty-uploaded lecture PDFs, reference materials, and AI-synthesized summaries.
          </p>
        </div>

        {isStudent && (
          <button className="btn btn-ai" onClick={() => navigate('/ai-study-buddy')}>
            <Bot size={16} /> Open Missed Class Assistant
          </button>
        )}
      </div>

      {/* Notes Grid */}
      {notes.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            backgroundColor: '#ffffff',
            borderRadius: 'var(--radius-xl)'
          }}
        >
          <BookOpen size={32} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
          <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
            No Study Materials Uploaded Yet
          </h4>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            Your faculty instructors haven't uploaded lecture notes for your enrolled courses yet. Check back soon!
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
          {notes.map((n) => (
            <div
              key={n.id}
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
                      backgroundColor: 'var(--pastel-blue-bg)',
                      color: 'var(--pastel-blue-text)',
                      border: '1px solid var(--pastel-blue-border)',
                      fontSize: '0.72rem',
                      fontWeight: 700
                    }}
                  >
                    {n.subject_code}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
                    {n.created_at ? new Date(n.created_at).toLocaleDateString() : ''}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {n.title}
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Prof. {n.faculty_name}
                </p>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-main)', marginTop: '10px', lineHeight: 1.5 }}>
                  {n.description || 'Official lecture material and derivations for exam preparation.'}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                <a
                  href={n.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                  style={{ flex: 1, fontSize: '0.82rem', textDecoration: 'none' }}
                >
                  <Download size={14} /> PDF Notes
                </a>
                {isStudent && (
                  <button
                    className="btn btn-ai"
                    onClick={() => navigate('/ai-study-buddy')}
                    style={{ flex: 1, fontSize: '0.82rem' }}
                  >
                    <Sparkles size={14} /> AI Recap
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
