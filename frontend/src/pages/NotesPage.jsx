import React, { useState, useEffect } from 'react';
import { BookOpen, Download, ExternalLink, Sparkles, Bot, Upload, Trash2, Layers, Search } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const STORAGE_KEY = 'klaso_selected_material_subject_id';

export const NotesPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStudent = user?.role === 'student';
  const isFaculty = user?.role === 'faculty';

  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [materials, setMaterials] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  // Faculty Upload Form
  const [showUpload, setShowUpload] = useState(false);
  const [uploadSubjectId, setUploadSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const persistSelection = (subj) => {
    if (!subj) return;
    const idStr = String(subj.subject_id);
    sessionStorage.setItem(STORAGE_KEY, idStr);
    if (subj.subject_code) {
      setSearchParams({ subject: subj.subject_code }, { replace: true });
    }
  };

  const loadSubjects = (preferredId = null) => {
    setLoadingSubjects(true);
    api.get('/materials/subjects')
      .then((res) => {
        const list = res || [];
        setSubjects(list);

        if (list.length === 0) {
          setSelectedSubjectId('');
          setUploadSubjectId('');
          setMaterials([]);
          return;
        }

        const queryCode = (searchParams.get('subject') || '').trim().toUpperCase();
        const storedId = sessionStorage.getItem(STORAGE_KEY);

        let chosen = null;
        if (preferredId) {
          chosen = list.find((s) => String(s.subject_id) === String(preferredId));
        }
        if (!chosen && queryCode) {
          chosen = list.find((s) => (s.subject_code || '').toUpperCase() === queryCode);
        }
        if (!chosen && storedId) {
          chosen = list.find((s) => String(s.subject_id) === String(storedId));
        }
        if (!chosen) {
          chosen = list[0];
        }

        const chosenIdStr = String(chosen.subject_id);
        setSelectedSubjectId(chosenIdStr);
        setUploadSubjectId(chosenIdStr);
        persistSelection(chosen);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoadingSubjects(false));
  };

  const loadMaterialsForSubject = (subjId) => {
    if (!subjId) {
      setMaterials([]);
      return;
    }
    setLoadingMaterials(true);
    api.get(`/materials?subject_id=${subjId}`)
      .then((res) => setMaterials(res || []))
      .catch((err) => {
        console.error(err);
        setMaterials([]);
      })
      .finally(() => setLoadingMaterials(false));
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  useEffect(() => {
    if (selectedSubjectId) {
      loadMaterialsForSubject(selectedSubjectId);
      setUploadSubjectId(selectedSubjectId);
    } else {
      setMaterials([]);
    }
  }, [selectedSubjectId]);

  const handleSubjectChange = (e) => {
    const nextId = e.target.value;
    setSelectedSubjectId(nextId);
    setUploadSubjectId(nextId);
    setSearchQuery('');
    const matched = subjects.find((s) => String(s.subject_id) === String(nextId));
    persistSelection(matched);
  };

  const handleUploadMaterial = (e) => {
    e.preventDefault();
    if (!uploadSubjectId || !title.trim()) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('description', description.trim());
    formData.append('subject_id', uploadSubjectId);
    formData.append('content_text', description.trim());
    if (linkUrl.trim()) {
      formData.append('link_url', linkUrl.trim());
    }
    if (file) {
      formData.append('file', file);
    }

    api.post('/faculty/notes', formData)
      .then(() => {
        setShowUpload(false);
        setTitle('');
        setDescription('');
        setLinkUrl('');
        setFile(null);
        const uploadedSubj = subjects.find((s) => String(s.subject_id) === String(uploadSubjectId));
        setSelectedSubjectId(String(uploadSubjectId));
        persistSelection(uploadedSubj);
        loadSubjects(uploadSubjectId);
        loadMaterialsForSubject(uploadSubjectId);
      })
      .catch((err) => alert(err.message || 'Failed to upload material.'))
      .finally(() => setUploading(false));
  };

  const handleDeleteMaterial = (noteId) => {
    if (!window.confirm('Delete this course material?')) return;
    api.delete(`/faculty/materials/${noteId}`)
      .then(() => {
        loadSubjects(selectedSubjectId);
        loadMaterialsForSubject(selectedSubjectId);
      })
      .catch((err) => alert(err.message));
  };

  const activeSubject = subjects.find((s) => String(s.subject_id) === String(selectedSubjectId));
  const filteredMaterials = materials.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (m.title || '').toLowerCase().includes(q);
  });

  if (loadingSubjects) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading subject-wise course materials...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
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
            {isFaculty
              ? 'Select a subject you teach to view, search, or upload lecture materials.'
              : 'Choose an enrolled subject from the dropdown to view and download its materials.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {isFaculty && subjects.length > 0 && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setUploadSubjectId(selectedSubjectId || String(subjects[0].subject_id));
                setShowUpload(true);
              }}
            >
              <Upload size={16} /> Upload Material
            </button>
          )}
          {isStudent && (
            <button className="btn btn-ai" onClick={() => navigate('/ai-study-buddy')}>
              <Bot size={16} /> Open Missed Class Assistant
            </button>
          )}
        </div>
      </div>

      {/* Subject Dropdown & Materials Section */}
      {subjects.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 20px', backgroundColor: '#ffffff', borderRadius: 'var(--radius-xl)' }}>
          <Layers size={32} color="var(--text-light)" style={{ margin: '0 auto 10px' }} />
          <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
            No Enrolled or Assigned Subjects Yet
          </h4>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {isFaculty
              ? 'Ask campus administration to assign you to a subject slot before uploading materials.'
              : 'No subjects have been assigned to your enrollment yet.'}
          </p>
        </div>
      ) : (
        <>
          {/* Subject Dropdown + Title Search Card */}
          <div
            className="card"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 22px'
            }}
          >
            <div className="notes-filter-row">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: '0 1 auto', width: '100%', maxWidth: '320px' }}>
                <label
                  htmlFor="subject-select"
                  style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}
                >
                  Select Subject
                </label>
                <select
                  id="subject-select"
                  aria-label="Select Subject"
                  className="form-control notes-subject-select"
                  value={selectedSubjectId}
                  onChange={handleSubjectChange}
                  style={{ cursor: 'pointer', fontWeight: 600, height: '42px' }}
                >
                  {subjects.map((subj) => {
                    const countLabel = subj.material_count === 1 ? '1 file' : `${subj.material_count} files`;
                    return (
                      <option key={subj.subject_id} value={String(subj.subject_id)}>
                        {subj.subject_code} - {subj.subject_name} ({countLabel})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: '1 1 220px', minWidth: '200px' }}>
                <label
                  htmlFor="material-search"
                  style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}
                >
                  Search by Title
                </label>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={16}
                    color="var(--text-light)"
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                  <input
                    id="material-search"
                    type="search"
                    className="form-control notes-search-input"
                    placeholder="Filter materials by title..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ paddingLeft: '36px', height: '42px' }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Active Subject Materials */}
          <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {activeSubject ? `${activeSubject.subject_code} - ${activeSubject.subject_name}` : 'Subject Materials'}
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Showing materials strictly belonging to this subject
                </p>
              </div>
              {activeSubject?.faculty_name && (
                <span className="badge" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary-text)' }}>
                  {activeSubject.slot ? `Slot ${activeSubject.slot} • ` : ''}{activeSubject.faculty_name}
                </span>
              )}
            </div>

            {loadingMaterials ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading materials...
              </div>
            ) : materials.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 18px', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                <BookOpen size={30} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
                <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  No materials uploaded for this subject yet.
                </h4>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {isFaculty
                    ? 'Click "Upload Material" to attach PDFs or links for this subject.'
                    : 'Your faculty has not uploaded study materials for this subject yet.'}
                </p>
              </div>
            ) : filteredMaterials.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 18px', background: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                <Search size={26} color="var(--text-light)" style={{ margin: '0 auto 8px' }} />
                <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  No materials match &ldquo;{searchQuery}&rdquo;.
                </h4>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Clear the search filter to view all materials for this subject.
                </p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                {filteredMaterials.map((m) => (
                  <div
                    key={m.id}
                    className="card"
                    style={{
                      backgroundColor: '#fcfcfd',
                      border: '1px solid var(--border-light)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span className="badge" style={{ backgroundColor: 'var(--pastel-blue-bg)', color: 'var(--pastel-blue-text)', fontSize: '0.72rem' }}>
                          {m.subject_code}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
                          {m.created_at ? new Date(m.created_at).toLocaleDateString() : ''}
                        </span>
                      </div>

                      <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        {m.title}
                      </h4>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Uploaded by {m.faculty_name}
                      </p>
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-main)', marginTop: '10px', lineHeight: 1.5 }}>
                        {m.description || 'No description provided.'}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
                      {m.file_url && (
                        <a
                          href={m.file_url}
                          download
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary"
                          style={{ flex: 1, fontSize: '0.82rem', textDecoration: 'none' }}
                        >
                          <Download size={14} /> Download File
                        </a>
                      )}
                      {m.link_url && (
                        <a
                          href={m.link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-outline"
                          style={{ flex: 1, fontSize: '0.82rem', textDecoration: 'none' }}
                        >
                          <ExternalLink size={14} /> Open Link
                        </a>
                      )}
                      {isStudent && (
                        <button
                          className="btn btn-ai"
                          onClick={() => navigate('/ai-study-buddy')}
                          style={{ flex: 1, fontSize: '0.82rem' }}
                        >
                          <Sparkles size={14} /> AI Recap
                        </button>
                      )}
                      {isFaculty && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => handleDeleteMaterial(m.id)}
                          style={{ color: '#ef4444', borderColor: '#fca5a5', padding: '6px 10px' }}
                          title="Delete Material"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Faculty Upload Material Modal */}
      {showUpload && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', backgroundColor: '#ffffff' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '12px' }}>Upload Course Material</h3>
            <form onSubmit={handleUploadMaterial}>
              <div className="form-group">
                <label>Subject</label>
                <select
                  className="form-control"
                  value={uploadSubjectId}
                  onChange={(e) => setUploadSubjectId(e.target.value)}
                  required
                >
                  {subjects.map((s) => (
                    <option key={s.subject_id} value={String(s.subject_id)}>
                      {s.subject_code} - {s.subject_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Material Title</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Lecture 3 Notes"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  className="form-control"
                  rows={3}
                  placeholder="Brief summary of topics covered..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>External Reference Link (optional)</label>
                <input
                  type="url"
                  className="form-control"
                  placeholder="https://..."
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Upload PDF / Document (optional)</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                  className="form-control"
                  onChange={(e) => setFile(e.target.files[0])}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowUpload(false)} disabled={uploading}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
