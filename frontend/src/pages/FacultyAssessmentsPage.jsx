import React, { useState, useEffect } from 'react';
import { ClipboardCheck, Plus, Save, Trash2, Users, BookOpen, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../services/api';

export const FacultyAssessmentsPage = () => {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Create Assessment form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formName, setFormName] = useState('');
  const [formSubjectId, setFormSubjectId] = useState('');
  const [formType, setFormType] = useState('Internal');
  const [formMaxMarks, setFormMaxMarks] = useState('50');
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formDesc, setFormDesc] = useState('');
  const [creating, setCreating] = useState(false);

  // Award / Edit Marks panel
  const [activeAssessment, setActiveAssessment] = useState(null);
  const [studentRows, setStudentRows] = useState([]);
  const [marksLoading, setMarksLoading] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);
  const [marksMsg, setMarksMsg] = useState('');

  const loadInitialData = () => {
    setLoading(true);
    Promise.all([
      api.get('/faculty/classes'),
      api.get('/faculty/assessments')
    ])
      .then(([clsList, assList]) => {
        setClasses(clsList || []);
        const uniqSubj = [];
        const seen = new Set();
        (clsList || []).forEach((c) => {
          if (!seen.has(c.subject_id)) {
            seen.add(c.subject_id);
            uniqSubj.push({
              subject_id: c.subject_id,
              subject_code: c.subject_code,
              subject_name: c.subject_name
            });
          }
        });
        setSubjects(uniqSubj);
        if (uniqSubj.length > 0 && !formSubjectId) {
          setFormSubjectId(String(uniqSubj[0].subject_id));
        }
        setAssessments(assList || []);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleCreateAssessment = (e) => {
    e.preventDefault();
    if (!formSubjectId || !formName.trim()) return;
    setCreating(true);
    api.post('/faculty/assessments', {
      name: formName.trim(),
      subject_id: Number(formSubjectId),
      assessment_type: formType,
      max_marks: Number(formMaxMarks),
      assessment_date: formDate,
      description: formDesc.trim() || null
    })
      .then(() => {
        setShowCreateModal(false);
        setFormName('');
        setFormDesc('');
        loadInitialData();
      })
      .catch((err) => alert(err.message || 'Failed to create assessment.'))
      .finally(() => setCreating(false));
  };

  const handleDeleteAssessment = (assessmentId) => {
    if (!window.confirm('Delete this assessment and all recorded student marks?')) return;
    api.delete(`/faculty/assessments/${assessmentId}`)
      .then(() => {
        if (activeAssessment?.id === assessmentId) {
          setActiveAssessment(null);
          setStudentRows([]);
        }
        loadInitialData();
      })
      .catch((err) => alert(err.message));
  };

  const handleOpenAssessment = (ass) => {
    setMarksLoading(true);
    setMarksMsg('');
    api.get(`/faculty/assessments/${ass.id}/marks`)
      .then((res) => {
        setActiveAssessment(res.assessment);
        setStudentRows(
          (res.students || []).map((st) => ({
            ...st,
            input_marks: st.marks_obtained !== null && st.marks_obtained !== undefined ? String(st.marks_obtained) : '',
            input_remarks: st.remarks || ''
          }))
        );
      })
      .catch((err) => alert(err.message || 'Could not load student roster.'))
      .finally(() => setMarksLoading(false));
  };

  const handleMarkChange = (studentId, val) => {
    setStudentRows((prev) =>
      prev.map((row) => (row.student_id === studentId ? { ...row, input_marks: val } : row))
    );
  };

  const handleRemarksChange = (studentId, val) => {
    setStudentRows((prev) =>
      prev.map((row) => (row.student_id === studentId ? { ...row, input_remarks: val } : row))
    );
  };

  const handleSaveMarks = () => {
    if (!activeAssessment) return;
    setMarksMsg('');

    const entries = [];
    for (const row of studentRows) {
      if (row.input_marks === '' || row.input_marks === null || row.input_marks === undefined) {
        continue;
      }
      const num = Number(row.input_marks);
      if (Number.isNaN(num) || num < 0 || num > activeAssessment.max_marks) {
        setMarksMsg(`Error: Marks for ${row.full_name} must be between 0 and ${activeAssessment.max_marks}.`);
        return;
      }
      entries.push({
        student_id: row.student_id,
        marks_obtained: num,
        remarks: row.input_remarks || null
      });
    }

    if (entries.length === 0) {
      setMarksMsg('Error: Enter marks for at least one student before saving.');
      return;
    }

    setSavingMarks(true);
    api.put(`/faculty/assessments/${activeAssessment.id}/marks`, { marks: entries })
      .then((res) => {
        setMarksMsg(res.message || 'Marks saved successfully!');
        loadInitialData();
        handleOpenAssessment(activeAssessment);
      })
      .catch((err) => setMarksMsg(`Error: ${err.message}`))
      .finally(() => setSavingMarks(false));
  };

  const filteredAssessments = selectedSubjectFilter
    ? assessments.filter((a) => String(a.subject_id) === String(selectedSubjectFilter))
    : assessments;

  if (loading) {
    return <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading Assessments Workspace...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #fff7ed 0%, #f5f3ff 100%)',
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
            <ClipboardCheck size={20} color="var(--primary)" />
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Assessments & Award Marks
            </h2>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Create exams, quizzes, internals, or assignments for your subjects and grade enrolled students.
          </p>
        </div>

        <button
          className="btn btn-primary"
          disabled={subjects.length === 0}
          onClick={() => setShowCreateModal(true)}
        >
          <Plus size={16} /> New Assessment
        </button>
      </div>

      {/* Filter Bar */}
      {subjects.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-muted)' }}>Filter by Subject:</span>
          <button
            type="button"
            className={`btn ${selectedSubjectFilter === '' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            onClick={() => setSelectedSubjectFilter('')}
          >
            All Subjects ({assessments.length})
          </button>
          {subjects.map((s) => (
            <button
              key={s.subject_id}
              type="button"
              className={`btn ${String(selectedSubjectFilter) === String(s.subject_id) ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
              onClick={() => setSelectedSubjectFilter(String(s.subject_id))}
            >
              {s.subject_code} — {s.subject_name}
            </button>
          ))}
        </div>
      )}

      {/* Assessments List */}
      {subjects.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '44px 20px' }}>
          <BookOpen size={30} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
          <h4 style={{ fontWeight: 700 }}>No Assigned Subjects</h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            You need at least one subject slot assigned by Admin to create assessments.
          </p>
        </div>
      ) : filteredAssessments.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '44px 20px' }}>
          <ClipboardCheck size={30} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
          <h4 style={{ fontWeight: 700 }}>No assessments created yet</h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', marginTop: '4px' }}>
            Click <strong>New Assessment</strong> to create an Internal, Quiz, Assignment, or Exam.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '16px' }}>
          {filteredAssessments.map((a) => {
            const isSelected = activeAssessment?.id === a.id;
            return (
              <div
                key={a.id}
                className="card"
                style={{
                  backgroundColor: '#ffffff',
                  border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '18px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span className="badge" style={{ background: 'var(--pastel-blue-bg)', color: 'var(--pastel-blue-text)' }}>
                    {a.subject_code}
                  </span>
                  <span className="badge" style={{ background: 'var(--pastel-lavender-bg)', color: 'var(--pastel-lavender-text)' }}>
                    {a.assessment_type}
                  </span>
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>{a.name}</h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {a.subject_name} • Date: {a.assessment_date}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '0.82rem', color: 'var(--text-main)', fontWeight: 600 }}>
                  <span>Max Marks: {a.max_marks}</span>
                  <span>Graded: {a.graded_count}/{a.enrolled_count}</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: '0.82rem' }}
                    onClick={() => handleOpenAssessment(a)}
                  >
                    <Users size={14} /> {a.graded_count > 0 ? 'View / Edit Marks' : 'Award Marks'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ color: '#ef4444', borderColor: '#fca5a5', padding: '6px 10px' }}
                    onClick={() => handleDeleteAssessment(a.id)}
                    title="Delete Assessment"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Grading Panel */}
      {activeAssessment && (
        <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px', borderLeft: '4px solid var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                Grade Sheet: {activeAssessment.name} ({activeAssessment.subject_code})
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Type: {activeAssessment.assessment_type} | Max Marks: <strong>{activeAssessment.max_marks}</strong> | Date: {activeAssessment.assessment_date}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSaveMarks}
              disabled={savingMarks || studentRows.length === 0}
            >
              <Save size={15} /> {savingMarks ? 'Saving...' : 'Save All Marks'}
            </button>
          </div>

          {marksMsg && (
            <div
              style={{
                marginBottom: '14px',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '0.86rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: marksMsg.startsWith('Error') ? '#fee2e2' : '#ecfdf5',
                color: marksMsg.startsWith('Error') ? '#991b1b' : '#065f46',
                border: marksMsg.startsWith('Error') ? '1px solid #fca5a5' : '1px solid #a7f3d0'
              }}
            >
              {marksMsg.startsWith('Error') ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              {marksMsg}
            </div>
          )}

          {marksLoading ? (
            <div style={{ padding: '24px', color: 'var(--text-muted)' }}>Loading enrolled students...</div>
          ) : studentRows.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', color: 'var(--text-muted)' }}>
              No students are currently enrolled in {activeAssessment.subject_name}.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="klaso-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Reg No</th>
                    <th>Marks Obtained (0 - {activeAssessment.max_marks})</th>
                    <th>Percentage</th>
                    <th>Remarks (optional)</th>
                  </tr>
                </thead>
                <tbody>
                  {studentRows.map((st) => {
                    const num = Number(st.input_marks);
                    const valid = st.input_marks !== '' && !Number.isNaN(num) && num >= 0 && num <= activeAssessment.max_marks;
                    const pct = valid && activeAssessment.max_marks > 0 ? ((num / activeAssessment.max_marks) * 100).toFixed(1) : '—';
                    return (
                      <tr key={st.student_id}>
                        <td style={{ fontWeight: 700 }}>{st.full_name}</td>
                        <td style={{ fontFamily: 'monospace' }}>{st.reg_no || '-'}</td>
                        <td>
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max={activeAssessment.max_marks}
                            className="form-control"
                            style={{ maxWidth: '140px' }}
                            value={st.input_marks}
                            onChange={(e) => handleMarkChange(st.student_id, e.target.value)}
                            placeholder={`0 - ${activeAssessment.max_marks}`}
                          />
                        </td>
                        <td style={{ fontWeight: 700 }}>{pct === '—' ? '—' : `${pct}%`}</td>
                        <td>
                          <input
                            type="text"
                            className="form-control"
                            value={st.input_remarks}
                            onChange={(e) => handleRemarksChange(st.student_id, e.target.value)}
                            placeholder="Optional remarks"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create Assessment Modal */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', backgroundColor: '#ffffff' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '12px' }}>Create New Assessment</h3>
            <form onSubmit={handleCreateAssessment}>
              <div className="form-group">
                <label>Subject</label>
                <select className="form-control" value={formSubjectId} onChange={(e) => setFormSubjectId(e.target.value)} required>
                  {subjects.map((s) => (
                    <option key={s.subject_id} value={s.subject_id}>
                      {s.subject_code} — {s.subject_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Assessment Name</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Internal Assessment 1"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label>Type</label>
                  <select className="form-control" value={formType} onChange={(e) => setFormType(e.target.value)}>
                    <option value="Internal">Internal</option>
                    <option value="Quiz">Quiz</option>
                    <option value="Assignment">Assignment</option>
                    <option value="Exam">Exam</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Max Marks</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    className="form-control"
                    value={formMaxMarks}
                    onChange={(e) => setFormMaxMarks(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Assessment Date</label>
                <input type="date" className="form-control" value={formDate} onChange={(e) => setFormDate(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Description (optional)</label>
                <textarea className="form-control" rows={2} value={formDesc} onChange={(e) => setFormDesc(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowCreateModal(false)} disabled={creating}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={creating}>
                  {creating ? 'Creating...' : 'Create Assessment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
