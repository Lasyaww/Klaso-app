import React, { useState, useEffect } from 'react';
import { Upload, Download, UserPlus, Mail, CheckCircle2, AlertCircle, RefreshCw, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

export const BulkRegisterUsersPage = () => {
  const navigate = useNavigate();

  // Single user form state
  const [singleName, setSingleName] = useState('');
  const [singleEmail, setSingleEmail] = useState('');
  const [singleRole, setSingleRole] = useState('student');
  const [singleRegNo, setSingleRegNo] = useState('');
  const [singleSemester, setSingleSemester] = useState('5th Semester');
  const [singleSection, setSingleSection] = useState('Section A');
  const [singleSubmitting, setSingleSubmitting] = useState(false);
  const [singleMsg, setSingleMsg] = useState({ text: '', type: '' });

  // Bulk CSV state
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [commitLoading, setCommitLoading] = useState(false);
  const [bulkMsg, setBulkMsg] = useState({ text: '', type: '' });

  // Results / Invite logs
  const [results, setResults] = useState([]);
  const [resendingId, setResendingId] = useState(null);

  const loadLogs = () => {
    api.get('/admin/bulk-register/logs')
      .then((res) => setResults(res || []))
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    loadLogs();
  }, []);

  // Poll briefly while any invite email is still queued in BackgroundTasks
  useEffect(() => {
    const hasQueued = results.some((r) => r.status === 'queued');
    if (!hasQueued) return;
    const timer = setInterval(loadLogs, 1500);
    return () => clearInterval(timer);
  }, [results]);

  const handleDownloadTemplate = async () => {
    try {
      const token = localStorage.getItem('klaso_token');
      const res = await fetch('/api/admin/bulk-register/template', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error('Could not download CSV template.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'klaso_bulk_users_template.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setBulkMsg({ text: '', type: '' });
    setPreviewLoading(true);

    const formData = new FormData();
    formData.append('file', file);

    api.post('/admin/bulk-register/preview', formData)
      .then((res) => {
        setPreviewData(res);
      })
      .catch((err) => {
        setPreviewData(null);
        setBulkMsg({ text: err.message || 'Failed to parse CSV.', type: 'error' });
      })
      .finally(() => {
        setPreviewLoading(false);
        e.target.value = '';
      });
  };

  const handleCommitBulk = () => {
    if (!previewData || previewData.valid_count === 0) return;
    setCommitLoading(true);
    setBulkMsg({ text: '', type: '' });

    api.post('/admin/bulk-register/commit', { rows: previewData.rows })
      .then((res) => {
        setBulkMsg({
          text: `Created ${res.created_count} account(s) and queued credential emails.${res.skipped_count > 0 ? ` Skipped ${res.skipped_count} invalid row(s).` : ''}`,
          type: 'success'
        });
        setPreviewData(null);
        loadLogs();
      })
      .catch((err) => {
        setBulkMsg({ text: err.message || 'Bulk creation failed.', type: 'error' });
      })
      .finally(() => setCommitLoading(false));
  };

  const handleSingleSubmit = (e) => {
    e.preventDefault();
    setSingleMsg({ text: '', type: '' });
    setSingleSubmitting(true);

    api.post('/admin/users/single', {
      name: singleName,
      email: singleEmail,
      role: singleRole,
      reg_number: singleRole === 'student' ? singleRegNo : (singleRegNo || ''),
      semester: singleSemester,
      section: singleSection
    })
      .then((res) => {
        setSingleMsg({ text: res.message || 'User created and email queued.', type: 'success' });
        setSingleName('');
        setSingleEmail('');
        setSingleRegNo('');
        loadLogs();
      })
      .catch((err) => {
        setSingleMsg({ text: err.message || 'Failed to add user.', type: 'error' });
      })
      .finally(() => setSingleSubmitting(false));
  };

  const handleResend = (userId) => {
    setResendingId(userId);
    api.post(`/admin/bulk-register/resend/${userId}`)
      .then(() => loadLogs())
      .catch((err) => alert(err.message || 'Resend failed.'))
      .finally(() => setResendingId(null));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #fff1f2 0%, #f5f3ff 100%)',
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
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
            style={{ padding: '5px 12px', fontSize: '0.8rem', marginBottom: '10px' }}
          >
            <ArrowLeft size={14} /> Back to Admin Console
          </button>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>
            Bulk Register Users & Credential Invites
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Upload a CSV (up to 500 rows) or add a user individually. Secure temporary passwords are generated and emailed automatically.
          </p>
        </div>

        <button type="button" className="btn btn-secondary" onClick={handleDownloadTemplate}>
          <Download size={16} /> Download CSV Template
        </button>
      </div>

      {/* Single Add User Form */}
      <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px' }}>
        <h3 style={{ fontSize: '1.08rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <UserPlus size={18} color="var(--primary)" /> Single User Registration
        </h3>
        {singleMsg.text && (
          <div
            style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              background: singleMsg.type === 'error' ? '#fee2e2' : '#ecfdf5',
              color: singleMsg.type === 'error' ? '#991b1b' : '#065f46',
              border: singleMsg.type === 'error' ? '1px solid #fca5a5' : '1px solid #a7f3d0'
            }}
          >
            {singleMsg.text}
          </div>
        )}
        <form onSubmit={handleSingleSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Full Name</label>
            <input type="text" className="form-control" value={singleName} onChange={(e) => setSingleName(e.target.value)} required />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Email</label>
            <input type="email" className="form-control" value={singleEmail} onChange={(e) => setSingleEmail(e.target.value)} required />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Role</label>
            <select className="form-control" value={singleRole} onChange={(e) => setSingleRole(e.target.value)}>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>{singleRole === 'student' ? 'Reg Number (Required)' : 'Faculty ID (Optional)'}</label>
            <input
              type="text"
              className="form-control"
              value={singleRegNo}
              onChange={(e) => setSingleRegNo(e.target.value)}
              required={singleRole === 'student'}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Semester</label>
            <input type="text" className="form-control" value={singleSemester} onChange={(e) => setSingleSemester(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Section</label>
            <input type="text" className="form-control" value={singleSection} onChange={(e) => setSingleSection(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0, justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={singleSubmitting} style={{ marginTop: '22px' }}>
              <Mail size={15} /> {singleSubmitting ? 'Adding...' : 'Add User & Email'}
            </button>
          </div>
        </form>
      </div>

      {/* Bulk CSV Upload & Validation Preview */}
      <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Upload size={18} color="var(--primary)" /> Upload CSV File
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Columns: <code>name, email, role, reg_number, semester, section</code> (max 500 rows)
            </p>
          </div>
          <label className="btn btn-primary" style={{ cursor: 'pointer', marginBottom: 0 }}>
            <Upload size={15} /> {previewLoading ? 'Validating CSV...' : 'Choose CSV File'}
            <input type="file" accept=".csv" onChange={handleCsvUpload} style={{ display: 'none' }} disabled={previewLoading} />
          </label>
        </div>

        {bulkMsg.text && (
          <div
            style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '0.85rem',
              background: bulkMsg.type === 'error' ? '#fee2e2' : '#ecfdf5',
              color: bulkMsg.type === 'error' ? '#991b1b' : '#065f46',
              border: bulkMsg.type === 'error' ? '1px solid #fca5a5' : '1px solid #a7f3d0'
            }}
          >
            {bulkMsg.text}
          </div>
        )}

        {previewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '12px', background: '#f8fafc', borderRadius: '10px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <span className="badge badge-neutral">Total Rows: {previewData.total_rows}</span>
                <span className="badge badge-good">Valid: {previewData.valid_count}</span>
                <span className={`badge ${previewData.invalid_count > 0 ? 'badge-critical' : 'badge-neutral'}`}>
                  Invalid (Will Skip): {previewData.invalid_count}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={previewData.valid_count === 0 || commitLoading}
                onClick={handleCommitBulk}
              >
                <Mail size={15} /> {commitLoading ? 'Creating...' : 'Create Accounts and Send Emails'}
              </button>
            </div>

            <div className="table-responsive">
              <table className="klaso-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Reg No</th>
                    <th>Semester / Section</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {previewData.rows.map((r) => (
                    <tr key={r.row_number} style={{ background: r.is_valid ? 'transparent' : '#fff1f2' }}>
                      <td>{r.row_number}</td>
                      <td style={{ fontWeight: 600 }}>{r.name || '—'}</td>
                      <td>{r.email || '—'}</td>
                      <td style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{r.role || '—'}</td>
                      <td>{r.reg_number || '—'}</td>
                      <td>{[r.semester, r.section].filter(Boolean).join(' • ') || '—'}</td>
                      <td>
                        {r.is_valid ? (
                          <span className="badge badge-good"><CheckCircle2 size={13} /> Valid</span>
                        ) : (
                          <span className="badge badge-critical" title={r.errors.join(', ')}>
                            <AlertCircle size={13} /> {r.errors.join('; ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Results & Resend Email Table */}
      <div className="card" style={{ backgroundColor: '#ffffff', padding: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 800 }}>Account Creation & Email Results ({results.length})</h3>
          <button type="button" className="btn btn-secondary" onClick={loadLogs} style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {results.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', background: '#f8fafc', borderRadius: '10px' }}>
            No bulk or single credential invites sent yet.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="klaso-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Reg No</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.log_id}>
                    <td style={{ fontWeight: 700 }}>{r.name}</td>
                    <td>{r.email}</td>
                    <td style={{ textTransform: 'uppercase', fontSize: '0.8rem' }}>{r.role}</td>
                    <td>{r.reg_number || '—'}</td>
                    <td>
                      <span
                        className={`badge ${
                          r.status === 'emailed' ? 'badge-good' : r.status === 'failed' ? 'badge-critical' : 'badge-warning'
                        }`}
                      >
                        {r.status === 'emailed' ? 'Created & Emailed' : r.status === 'failed' ? `Failed: ${r.error_message || 'SMTP error'}` : 'Created / Queued'}
                      </span>
                    </td>
                    <td>
                      {r.status !== 'emailed' && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => handleResend(r.user_id)}
                          disabled={resendingId === r.user_id}
                          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        >
                          <Mail size={13} /> {resendingId === r.user_id ? 'Sending...' : 'Resend email'}
                        </button>
                      )}
                    </td>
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
