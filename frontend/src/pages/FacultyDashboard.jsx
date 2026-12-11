import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  UserCheck, BookOpen, Upload, AlertTriangle, Users, Plus, CheckCircle,
  Trash2, Edit3, FileText, ExternalLink, Sparkles, HelpCircle, X, ClipboardCheck, Clock
} from 'lucide-react';
import api from '../services/api';
import { StudentAvatar } from '../components/StudentAvatar';

export const FacultyDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [classes, setClasses] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [materialSubjectFilter, setMaterialSubjectFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Note Upload Modal
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDesc, setNoteDesc] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [noteLinkUrl, setNoteLinkUrl] = useState('');
  const [noteFile, setNoteFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Replace Modal
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [replaceTargetNote, setReplaceTargetNote] = useState(null);
  const [replaceTitle, setReplaceTitle] = useState('');
  const [replaceDesc, setReplaceDesc] = useState('');
  const [replaceFile, setReplaceFile] = useState(null);
  const [replacing, setReplacing] = useState(false);

  // AI Quiz Studio Modal
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [quizTopic, setQuizTopic] = useState('');
  const [quizClassId, setQuizClassId] = useState('');
  const [quizDifficulty, setQuizDifficulty] = useState('Medium');
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState([]);

  const handleGenerateQuiz = (e) => {
    e.preventDefault();
    const selectedClass = classes.find((c) => c.id === Number(quizClassId));
    if (!selectedClass || !quizTopic.trim()) return;

    setGeneratingQuiz(true);
    setGeneratedQuestions([]);

    api
      .post('/ai/generate-quiz', {
        subject_id: selectedClass.subject_id,
        topic: quizTopic.trim(),
        difficulty: quizDifficulty,
        num_questions: 5
      })
      .then((res) => {
        const qs = res.questions || [];
        setGeneratedQuestions(qs);
      })
      .catch((err) => alert(err.message || 'Failed to generate quiz questions.'))
      .finally(() => setGeneratingQuiz(false));
  };

  const loadData = () => {
    Promise.all([
      api.get('/faculty/classes'),
      api.get('/faculty/low-attendance-alerts'),
      api.get('/faculty/materials').catch(() => [])
    ])
      .then(([cls, alrts, mats]) => {
        setClasses(cls);
        setAlerts(alrts);
        setMaterials(mats || []);
        if (cls.length > 0 && !selectedSubjectId) {
          setSelectedSubjectId(String(cls[0].subject_id));
        }
        if (cls.length > 0 && !quizClassId) {
          setQuizClassId(cls[0].id);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (location.state?.openQuizStudio) {
      if (classes.length > 0 && !quizClassId) {
        setQuizClassId(classes[0].id);
      }
      setShowQuizModal(true);
    }
  }, [location.state, classes]);

  const handleUploadNote = (e) => {
    e.preventDefault();
    const selectedClass = classes.find(c => String(c.subject_id) === String(selectedSubjectId));
    if (!selectedSubjectId) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('title', noteTitle);
    formData.append('description', noteDesc);
    formData.append('subject_id', selectedSubjectId);
    if (selectedClass?.id) {
      formData.append('class_session_id', selectedClass.id);
    }
    formData.append('content_text', noteDesc);
    if (noteLinkUrl.trim()) {
      formData.append('link_url', noteLinkUrl.trim());
    }
    if (noteFile) {
      formData.append('file', noteFile);
    }

    api.post('/faculty/notes', formData)
      .then(() => {
        alert("Course material uploaded successfully!");
        setShowNoteModal(false);
        setNoteTitle('');
        setNoteDesc('');
        setNoteLinkUrl('');
        setNoteFile(null);
        loadData();
      })
      .catch((err) => alert(err.message))
      .finally(() => setUploading(false));
  };

  const handleDeleteMaterial = (noteId) => {
    if (!window.confirm("Are you sure you want to delete this lecture document? Any generated AI summary cache will also be invalidated.")) {
      return;
    }
    api.delete(`/faculty/materials/${noteId}`)
      .then(() => {
        alert("Lecture material deleted.");
        loadData();
      })
      .catch((err) => alert(err.message));
  };

  const handleOpenReplace = (mat) => {
    setReplaceTargetNote(mat);
    setReplaceTitle(mat.title || '');
    setReplaceDesc(mat.description || '');
    setReplaceFile(null);
    setShowReplaceModal(true);
  };

  const handleSaveReplace = (e) => {
    e.preventDefault();
    if (!replaceTargetNote) return;

    setReplacing(true);
    const formData = new FormData();
    if (replaceTitle) formData.append('title', replaceTitle);
    if (replaceDesc !== undefined) formData.append('description', replaceDesc);
    if (replaceFile) formData.append('file', replaceFile);

    api.put(`/faculty/materials/${replaceTargetNote.id}`, formData)
      .then(() => {
        alert("Lecture document updated! Previous AI recovery summaries have been invalidated for regeneration.");
        setShowReplaceModal(false);
        setReplaceTargetNote(null);
        loadData();
      })
      .catch((err) => alert(err.message))
      .finally(() => setReplacing(false));
  };

  if (loading) return <div style={{ padding: '40px', color: '#64748b' }}>Loading Faculty Console...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Welcome Header */}
      <div className="card" style={{
        background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 60%, #fed7aa 100%)',
        border: '1px solid rgba(251, 146, 60, 0.25)',
        borderRadius: 'var(--radius-xl)',
        color: 'var(--text-main)',
        padding: '26px 32px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: 'var(--shadow-card)'
      }}>
        <div>
          <span className="badge" style={{ backgroundColor: 'var(--pastel-peach-bg)', color: 'var(--pastel-peach-text)', border: '1px solid var(--pastel-peach-border)', textTransform: 'uppercase', fontSize: '0.72rem', fontWeight: 700 }}>
            Faculty Control Center
          </span>
          <h2 style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '6px', color: 'var(--text-main)' }}>
            Welcome, {user?.full_name} 🎓
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Department: {user?.department || 'Computer Science'} | Designation: {user?.designation || 'Professor'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/faculty/assessments')}
            style={{ padding: '10px 16px', fontSize: '0.86rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#ffffff' }}
          >
            <ClipboardCheck size={16} /> Assessments & Marks
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (classes.length > 0 && !quizClassId) {
                setQuizClassId(classes[0].id);
              }
              setShowQuizModal(true);
            }}
            style={{
              padding: '10px 16px',
              fontSize: '0.86rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ffffff',
              borderColor: 'var(--pastel-lavender-border, #ddd6fe)',
              color: 'var(--pastel-lavender-text, #6d28d9)'
            }}
          >
            <Sparkles size={16} /> AI Quiz Studio
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowNoteModal(true)}
            disabled={classes.length === 0}
            style={{ padding: '10px 18px', fontSize: '0.88rem' }}
          >
            <Upload size={16} /> Upload Lecture Material
          </button>
        </div>
      </div>

      {/* Today's Slot Rotation Status */}
      {classes.length > 0 && (
        <div className="card" style={{ backgroundColor: '#ffffff', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <Clock size={18} color="var(--primary)" />
            <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              Today&apos;s Active Slots:{' '}
              {classes[0].today_is_instructional
                ? `Slots ${(classes[0].today_active_slots || []).join(' & ')}`
                : (classes[0].today_reason || 'Holiday / Weekend')}
            </span>
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Next Instructional Day ({classes[0].next_day_name}, {classes[0].next_day_date}):{' '}
            <strong>Slots {(classes[0].next_day_slots || []).join(' & ')}</strong>
          </div>
        </div>
      )}

      {/* Today's Teaching Sessions */}
      <div>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px' }}>Your Classes & Attendance Marking</h3>
        {classes.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '36px 20px', color: '#64748b' }}>
            No classes assigned yet. Ask campus administration to assign you to a subject slot.
          </div>
        ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          {classes.map(c => (
            <div key={c.id} className="card" style={{ borderLeft: c.is_active_today ? '4px solid var(--primary)' : '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {c.slot && <span className="badge" style={{ background: 'var(--pastel-lavender-bg)', color: 'var(--pastel-lavender-text)' }}>Slot {c.slot}</span>}
                    <span className="badge" style={{ background: '#fef3c7', color: '#92400e' }}>{c.subject_code}</span>
                    <span className={`badge ${c.is_active_today ? 'badge-good' : 'badge-neutral'}`}>
                      {c.is_active_today ? 'Active Today' : 'Off-Slot Today'}
                    </span>
                  </div>
                  <h4 style={{ fontSize: '1.1rem', fontWeight: 700, marginTop: '6px' }}>{c.subject_name}</h4>
                  <p style={{ fontSize: '0.85rem', color: '#64748b' }}>{c.semester} — {c.section}</p>
                </div>
                <span className="badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                  {c.start_time} - {c.end_time}
                </span>
              </div>

              <div style={{ margin: '14px 0', fontSize: '0.85rem', color: '#475569' }}>
                📍 Room: <strong>{c.room_number} ({c.building_name})</strong> | Enrolled Students: <strong>{c.total_students}</strong>
              </div>

              <button
                className="btn btn-primary"
                onClick={() => navigate(`/faculty/attendance/${c.id}`)}
                style={{ width: '100%', fontSize: '0.88rem' }}
              >
                <UserCheck size={16} /> {c.is_active_today ? 'Mark / Edit Attendance' : 'Open Attendance View'}
              </button>
            </div>
          ))}
        </div>
        )}
      </div>

      {/* Low Attendance Student Alerts */}
      {alerts.length > 0 && (
        <div className="card" style={{ borderLeft: '4px solid #ef4444' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', color: '#ef4444' }}>
            <AlertTriangle size={20} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Low Attendance Warning Roster ({alerts.length} Students)</h3>
          </div>
          <p style={{ fontSize: '0.88rem', color: '#64748b', marginBottom: '14px' }}>
            Students falling below the mandatory 75% attendance threshold in your subjects:
          </p>

          <div className="table-responsive">
            <table className="klaso-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Reg Number</th>
                  <th>Subject</th>
                  <th>Attendance Health</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((al, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <StudentAvatar
                          name={al.student_name}
                          studentId={al.student_id}
                          size={32}
                        />
                        <span>{al.student_name}</span>
                      </div>
                    </td>
                    <td>
                      <span
                        style={{
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          fontFamily: 'monospace'
                        }}
                      >
                        {al.reg_no}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{al.subject_code}</span> — {al.subject_name}
                    </td>
                    <td style={{ fontWeight: 700, color: al.severity === 'Critical' ? '#be123c' : '#c2410c' }}>
                      {al.attendance_percentage}% ({al.attended}/{al.total_classes} classes)
                    </td>
                    <td>
                      <span className={`badge ${al.severity === 'Critical' ? 'badge-critical' : 'badge-warning'}`}>
                        {al.severity === 'Critical' ? '🔴 Critical (<65%)' : '🟡 Warning (<75%)'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Uploaded Lecture Materials & Recovery Documents */}
      <div className="card" style={{ background: 'white' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BookOpen size={18} color="#d97706" /> Course Materials by Subject ({materials.filter(m => !materialSubjectFilter || String(m.subject_id) === String(materialSubjectFilter)).length})
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '2px' }}>
              Materials organized by subject for student study and Missed Class Recovery.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: '180px' }}
              value={materialSubjectFilter}
              onChange={(e) => setMaterialSubjectFilter(e.target.value)}
            >
              <option value="">All Taught Subjects</option>
              {Array.from(new Map(classes.map(c => [c.subject_id, c])).values()).map((c) => (
                <option key={c.subject_id} value={c.subject_id}>
                  {c.subject_code} — {c.subject_name}
                </option>
              ))}
            </select>
            <button className="btn btn-secondary" onClick={() => setShowNoteModal(true)} disabled={classes.length === 0} style={{ fontSize: '0.85rem', padding: '6px 14px' }}>
              <Plus size={16} /> Add Material
            </button>
          </div>
        </div>

        {materials.filter(m => !materialSubjectFilter || String(m.subject_id) === String(materialSubjectFilter)).length > 0 ? (
          <div className="table-responsive">
            <table className="klaso-table">
              <thead>
                <tr>
                  <th>Topic / Title</th>
                  <th>Subject</th>
                  <th>Description</th>
                  <th>Document</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {materials
                  .filter(m => !materialSubjectFilter || String(m.subject_id) === String(materialSubjectFilter))
                  .map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600 }}>{m.title}</td>
                    <td>
                      <span className="badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                        {m.subject_code}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.85rem', color: '#64748b', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {m.description || 'No description'}
                    </td>
                    <td>
                      {m.file_url ? (
                        <a
                          href={m.file_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <FileText size={15} /> View PDF <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Text Note</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          className="btn btn-outline"
                          onClick={() => handleOpenReplace(m)}
                          style={{ padding: '4px 8px', fontSize: '0.78rem' }}
                          title="Replace or Edit Document"
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          className="btn btn-outline"
                          onClick={() => handleDeleteMaterial(m.id)}
                          style={{ padding: '4px 8px', fontSize: '0.78rem', color: '#ef4444', borderColor: '#fca5a5' }}
                          title="Delete Document"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.9rem' }}>
            No lecture materials uploaded yet. Click <strong>Add Material</strong> to upload PDF notes for your classes.
          </div>
        )}
      </div>

      {/* Upload Note Modal */}
      {showNoteModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="card" style={{ width: '100%', maxWidth: '500px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Upload Lecture Material (PDF)</h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '16px' }}>
              Associate notes with a class and lecture topic for missed-class recovery.
            </p>
            <form onSubmit={handleUploadNote}>
              <div className="form-group">
                <label>Select Subject (Required)</label>
                <select className="form-control" value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(e.target.value)} required>
                  {Array.from(new Map(classes.map(c => [c.subject_id, c])).values()).map(c => (
                    <option key={c.subject_id} value={c.subject_id}>
                      {c.subject_code} - {c.subject_name} ({c.semester})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Lecture Topic / Material Title</label>
                <input type="text" className="form-control" placeholder="e.g. Unit 1 Lecture Notes" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Short Description</label>
                <textarea className="form-control" rows={3} placeholder="Key concepts, syllabus coverage or instructions..." value={noteDesc} onChange={(e) => setNoteDesc(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>External Reference Link (optional)</label>
                <input type="url" className="form-control" placeholder="https://..." value={noteLinkUrl} onChange={(e) => setNoteLinkUrl(e.target.value)} />
              </div>
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label>Upload PDF Document</label>
                <input type="file" accept="application/pdf" className="form-control" onChange={(e) => setNoteFile(e.target.files[0])} style={{ padding: '8px' }} />
                <span style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                  Text from this PDF will be used by Groq AI to generate student summaries and practice quizzes.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowNoteModal(false)} style={{ flex: 1 }} disabled={uploading}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Upload Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace / Edit Material Modal */}
      {showReplaceModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="card" style={{ width: '100%', maxWidth: '500px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '6px' }}>Edit / Replace Lecture Document</h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '16px' }}>
              Updating this document will invalidate previous AI summaries so students receive the new content.
            </p>
            <form onSubmit={handleSaveReplace}>
              <div className="form-group">
                <label>Lecture Topic / Title</label>
                <input type="text" className="form-control" value={replaceTitle} onChange={(e) => setReplaceTitle(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea className="form-control" rows={3} value={replaceDesc} onChange={(e) => setReplaceDesc(e.target.value)} />
              </div>
              <div className="form-group" style={{ marginTop: '12px' }}>
                <label>Replace with New PDF (optional)</label>
                <input type="file" accept="application/pdf" className="form-control" onChange={(e) => setReplaceFile(e.target.files[0])} style={{ padding: '8px' }} />
                {replaceTargetNote?.file_url && (
                  <span style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                    Current document: {replaceTargetNote.file_url.split('/').pop()}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowReplaceModal(false)} style={{ flex: 1 }} disabled={replacing}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={replacing}>
                  {replacing ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Quiz Studio Modal */}
      {showQuizModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', backgroundColor: '#ffffff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: '#1e293b' }}>AI Quiz Studio</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuizModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '16px' }}>
              Generate custom 5-question comprehension quizzes for your classes using Groq AI.
            </p>

            <form onSubmit={handleGenerateQuiz}>
              <div className="form-group">
                <label>Select Target Class</label>
                <select className="form-control" value={quizClassId} onChange={(e) => setQuizClassId(Number(e.target.value))}>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.subject_code} - {c.subject_name} ({c.semester})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Lecture Topic / Concept</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Graph Traversal Algorithms: BFS vs DFS"
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Difficulty Level</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {['Easy', 'Medium', 'Hard'].map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setQuizDifficulty(diff)}
                      style={{
                        flex: 1,
                        padding: '8px',
                        borderRadius: '8px',
                        border: quizDifficulty === diff ? '1.5px solid var(--primary)' : '1px solid #cbd5e1',
                        backgroundColor: quizDifficulty === diff ? 'var(--pastel-lavender-bg)' : '#ffffff',
                        color: quizDifficulty === diff ? 'var(--pastel-lavender-text)' : '#64748b',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer'
                      }}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '14px', padding: '10px' }}
                disabled={generatingQuiz || !quizTopic.trim()}
              >
                {generatingQuiz ? 'Generating Questions with AI...' : 'Generate 5 Practice Questions'}
              </button>
            </form>

            {/* Generated Questions Preview */}
            {generatedQuestions.length > 0 && (
              <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '12px', color: '#15803d' }}>
                  ✓ {generatedQuestions.length} Questions Generated
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {generatedQuestions.map((q, idx) => (
                    <div key={idx} style={{ backgroundColor: '#faf9f6', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.85rem' }}>
                      <div style={{ fontWeight: 700, marginBottom: '6px', color: '#1e293b' }}>Q{idx + 1}. {q.question}</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.8rem', color: '#475569' }}>
                        {q.options?.map((opt, oIdx) => (
                          <div key={oIdx} style={{ padding: '4px 6px', borderRadius: '4px', backgroundColor: oIdx === q.correct_option ? '#dcfce7' : '#ffffff', fontWeight: oIdx === q.correct_option ? 700 : 400 }}>
                            {String.fromCharCode(65 + oIdx)}. {opt} {oIdx === q.correct_option && '✓'}
                          </div>
                        ))}
                      </div>
                      {q.explanation && (
                        <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#64748b', fontStyle: 'italic' }}>
                          💡 {q.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
