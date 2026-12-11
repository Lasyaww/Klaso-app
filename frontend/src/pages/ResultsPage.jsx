import React, { useState, useEffect } from 'react';
import { BarChart3, Award, BookOpen } from 'lucide-react';
import api from '../services/api';

export const ResultsPage = () => {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState({ total_obtained: 0, total_max: 0, overall_percentage: 0, assessment_count: 0 });
  const [loading, setLoading] = useState(true);

  const fetchResults = (subjId) => {
    setLoading(true);
    const url = subjId ? `/students/results?subject_id=${subjId}` : '/students/results';
    api.get(url)
      .then((res) => {
        setSubjects(res.subjects || []);
        setResults(res.results || []);
        setSummary(res.summary || { total_obtained: 0, total_max: 0, overall_percentage: 0, assessment_count: 0 });
      })
      .catch((err) => {
        console.error(err);
        setResults([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchResults(selectedSubjectId);
  }, [selectedSubjectId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #f5f3ff 0%, #e0f2fe 100%)',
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
            <BarChart3 size={20} color="var(--primary)" />
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Academic Results & Marks
            </h2>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            View your awarded assessment marks, subject totals, and overall percentage.
          </p>
        </div>
      </div>

      {/* Subject Filter Cards */}
      {subjects.length > 0 && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${selectedSubjectId === '' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSelectedSubjectId('')}
            style={{ fontSize: '0.84rem' }}
          >
            All Enrolled Subjects
          </button>
          {subjects.map((s) => (
            <button
              key={s.subject_id}
              type="button"
              className={`btn ${String(selectedSubjectId) === String(s.subject_id) ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSelectedSubjectId(String(s.subject_id))}
              style={{ fontSize: '0.84rem' }}
            >
              {s.subject_code} — {s.subject_name}
            </button>
          ))}
        </div>
      )}

      {/* Totals Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <div className="card" style={{ background: 'var(--pastel-lavender-bg)', borderColor: 'var(--pastel-lavender-border)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--pastel-lavender-text)' }}>
            {selectedSubjectId ? 'Subject Total' : 'Overall Total'}
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--pastel-lavender-text)', marginTop: '4px' }}>
            {summary.total_max > 0 ? `${summary.total_obtained} / ${summary.total_max}` : 'No marks yet'}
          </div>
        </div>

        <div className="card" style={{ background: 'var(--pastel-mint-bg)', borderColor: 'var(--pastel-mint-border)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--pastel-mint-text)' }}>
            {selectedSubjectId ? 'Subject Percentage' : 'Overall Percentage'}
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--pastel-mint-text)', marginTop: '4px' }}>
            {summary.total_max > 0 ? `${summary.overall_percentage}%` : '—'}
          </div>
        </div>

        <div className="card" style={{ background: 'var(--pastel-blue-bg)', borderColor: 'var(--pastel-blue-border)' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--pastel-blue-text)' }}>
            Assessments Graded
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--pastel-blue-text)', marginTop: '4px' }}>
            {summary.assessment_count}
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading your results...</div>
        ) : results.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
            <Award size={32} color="var(--text-light)" style={{ margin: '0 auto 10px' }} />
            <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
              No results yet
            </h4>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              Marks awarded by your faculty for internals, quizzes, assignments, or exams will appear here.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="klaso-table">
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Subject</th>
                  <th>Type</th>
                  <th>Date</th>
                  <th>Marks Obtained</th>
                  <th>Percentage</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.assessment_id}>
                    <td style={{ fontWeight: 700 }}>{r.assessment_name}</td>
                    <td>
                      <span className="badge" style={{ background: 'var(--pastel-blue-bg)', color: 'var(--pastel-blue-text)' }}>
                        {r.subject_code}
                      </span>{' '}
                      <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>{r.subject_name}</span>
                    </td>
                    <td>
                      <span className="badge" style={{ background: 'var(--pastel-lavender-bg)', color: 'var(--pastel-lavender-text)' }}>
                        {r.assessment_type}
                      </span>
                    </td>
                    <td>{r.assessment_date}</td>
                    <td style={{ fontWeight: 800 }}>
                      {r.marks_obtained} / {r.max_marks}
                    </td>
                    <td>
                      <span className={`badge ${r.percentage >= 75 ? 'badge-good' : r.percentage >= 50 ? 'badge-warning' : 'badge-critical'}`}>
                        {r.percentage}%
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>{r.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
