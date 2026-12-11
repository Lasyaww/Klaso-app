import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Users, BookOpen, Layers, Building, AlertTriangle, Plus, CheckCircle2, UserPlus, Clock, Trash2, Calendar, Upload } from 'lucide-react';
import api from '../services/api';

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [domains, setDomains] = useState([]);
  const [roster, setRoster] = useState([]);
  const [users, setUsers] = useState([]);
  const [newDomain, setNewDomain] = useState('');

  // Pre-authorized roster form
  const [rosterEmail, setRosterEmail] = useState('');
  const [rosterRegNo, setRosterRegNo] = useState('');
  const [rosterName, setRosterName] = useState('');
  const [rosterRole, setRosterRole] = useState('student');
  const [rosterDept, setRosterDept] = useState('Computer Science');
  const [rosterYear, setRosterYear] = useState('1st Year');
  const [rosterSection, setRosterSection] = useState('Section A');
  const [rosterDesignation, setRosterDesignation] = useState('Assistant Professor');
  const [rosterMsg, setRosterMsg] = useState('');
  const [loading, setLoading] = useState(true);

  // Academic Curriculum, Slot Rotation & Holiday Config State
  const [subjects, setSubjects] = useState([]);
  const [slots, setSlots] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [rotationConfig, setRotationConfig] = useState({ rotation_start_date: new Date().toISOString().split('T')[0], starting_group: 'AB', today: null, next_day: null });

  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjDept, setSubjDept] = useState('Computer Science');
  const [subjSem, setSubjSem] = useState('5');

  const [slotName, setSlotName] = useState('A');
  const [slotSubjId, setSlotSubjId] = useState('');
  const [slotFacultyId, setSlotFacultyId] = useState('');
  const [slotRoom, setSlotRoom] = useState('Room 101');
  const [slotBuilding, setSlotBuilding] = useState('Main Block');
  const [slotStart, setSlotStart] = useState('09:00 AM');
  const [slotEnd, setSlotEnd] = useState('10:00 AM');
  const [slotSemester, setSlotSemester] = useState('5th Semester');
  const [slotSection, setSlotSection] = useState('Section A');
  const [slotMsg, setSlotMsg] = useState('');

  const [holidayDate, setHolidayDate] = useState('');
  const [holidayDesc, setHolidayDesc] = useState('');

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = () => {
    Promise.all([
      api.get('/admin/dashboard-stats'),
      api.get('/admin/domains'),
      api.get('/admin/roster'),
      api.get('/admin/users'),
      api.get('/admin/subjects').catch(() => []),
      api.get('/admin/slots').catch(() => []),
      api.get('/admin/rotation-config').catch(() => null),
      api.get('/admin/holidays').catch(() => [])
    ])
      .then(([st, dom, rst, usr, subjList, slotList, rotCfg, holList]) => {
        setStats(st);
        setDomains(dom);
        setRoster(rst);
        setUsers(usr);
        setSubjects(subjList || []);
        setSlots(slotList || []);
        if (rotCfg) setRotationConfig(rotCfg);
        setHolidays(holList || []);
        if ((subjList || []).length > 0 && !slotSubjId) setSlotSubjId(String(subjList[0].id));
        const facs = (usr || []).filter(u => u.role === 'faculty');
        if (facs.length > 0 && !slotFacultyId) setSlotFacultyId(String(facs[0].id));
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  const handleAddSubject = (e) => {
    e.preventDefault();
    if (!subjCode.trim() || !subjName.trim()) return;
    api.post('/admin/subjects', {
      code: subjCode.trim(),
      name: subjName.trim(),
      department: subjDept.trim(),
      semester_number: Number(subjSem) || 5
    })
      .then((res) => {
        setSubjCode('');
        setSubjName('');
        setSlotSubjId(String(res.id));
        fetchAdminData();
      })
      .catch((err) => alert(err.message));
  };

  const handleSaveSlot = (e) => {
    e.preventDefault();
    setSlotMsg('');
    if (!slotSubjId || !slotFacultyId) {
      setSlotMsg('Error: Create at least one Subject and one Faculty account first.');
      return;
    }
    api.post('/admin/slots', {
      slot: slotName,
      subject_id: Number(slotSubjId),
      faculty_id: Number(slotFacultyId),
      room_number: slotRoom,
      building_name: slotBuilding,
      start_time: slotStart,
      end_time: slotEnd,
      semester: slotSemester,
      section: slotSection
    })
      .then((res) => {
        setSlotMsg(res.message || `Slot ${slotName} saved!`);
        fetchAdminData();
      })
      .catch((err) => setSlotMsg(`Error: ${err.message}`));
  };

  const handleDeleteSlot = (id) => {
    api.delete(`/admin/slots/${id}`)
      .then(() => fetchAdminData())
      .catch((err) => alert(err.message));
  };

  const handleSaveRotation = (e) => {
    e.preventDefault();
    api.put('/admin/rotation-config', {
      rotation_start_date: rotationConfig.rotation_start_date,
      starting_group: rotationConfig.starting_group
    })
      .then((res) => {
        setRotationConfig(res);
        alert('Rotation schedule updated!');
      })
      .catch((err) => alert(err.message));
  };

  const handleAddHoliday = (e) => {
    e.preventDefault();
    if (!holidayDate) return;
    api.post('/admin/holidays', { date: holidayDate, description: holidayDesc || 'Campus Holiday' })
      .then(() => {
        setHolidayDate('');
        setHolidayDesc('');
        fetchAdminData();
      })
      .catch((err) => alert(err.message));
  };

  const handleDeleteHoliday = (id) => {
    api.delete(`/admin/holidays/${id}`)
      .then(() => fetchAdminData())
      .catch((err) => alert(err.message));
  };

  const handleAddDomain = (e) => {
    e.preventDefault();
    if (!newDomain) return;
    api.post('/admin/domains', { domain: newDomain })
      .then((res) => {
        setDomains(prev => [...prev, res]);
        setNewDomain('');
      })
      .catch((err) => alert(err.message));
  };

  const handleAddToRoster = (e) => {
    e.preventDefault();
    setRosterMsg('');

    api.post('/admin/roster', {
      email: rosterEmail,
      reg_no: rosterRegNo,
      full_name: rosterName,
      role: rosterRole,
      department: rosterDept,
      year: rosterYear,
      section: rosterSection,
      designation: rosterDesignation
    })
      .then((res) => {
        setRoster(prev => [res, ...prev]);
        if (res.user_obj) {
          setUsers(prev => [res.user_obj, ...prev]);
        }
        setRosterMsg(`Successfully pre-authorized and auto-registered ${rosterRole} '${rosterName}' (${rosterRegNo})!`);
        setRosterEmail('');
        setRosterRegNo('');
        setRosterName('');
      })
      .catch((err) => {
        setRosterMsg(`Error: ${err.message}`);
      });
  };

  const handleToggleUserStatus = (userId) => {
    api.put(`/admin/users/${userId}/status`)
      .then(() => {
        setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_active: !u.is_active } : u));
      })
      .catch((err) => alert(err.message));
  };

  const handleDeleteRoster = (id) => {
    if (!window.confirm("Are you sure you want to delete this pre-authorized entry?")) return;

    api.delete(`/admin/roster/${id}`)
      .then(() => {
        setRoster(prev => prev.filter(r => r.id !== id));
      })
      .catch((err) => alert(err.message));
  };

  if (loading) return <div style={{ padding: '40px', color: '#64748b' }}>Loading System Administrator Console...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div className="card" style={{
        background: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 60%, #fecdd3 100%)',
        border: '1px solid rgba(225, 29, 72, 0.2)',
        borderRadius: 'var(--radius-xl)',
        color: 'var(--text-main)',
        padding: '26px 32px',
        boxShadow: 'var(--shadow-card)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--pastel-rose-text)', textTransform: 'uppercase', fontWeight: 700 }}>
              <ShieldCheck size={16} /> Campus Administrator Console
            </div>
            <h2 style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '4px', color: 'var(--text-main)' }}>
              Klaso Campus Master Administration 🏛️
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Control pre-authorized rosters, campus domains, user privileges, and system registries.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/admin/bulk-register')}>
            <Upload size={16} /> Bulk Register Users
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' }}>
        <div className="card" style={{ background: '#eff6ff', borderColor: '#bfdbfe' }}>
          <div style={{ color: '#1d4ed8', fontSize: '0.8rem', fontWeight: 700 }}>Total Students</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#1e40af', marginTop: '4px' }}>{stats?.total_students}</div>
        </div>

        <div className="card" style={{ background: '#fef3c7', borderColor: '#fde68a' }}>
          <div style={{ color: '#b45309', fontSize: '0.8rem', fontWeight: 700 }}>Total Faculty</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#92400e', marginTop: '4px' }}>{stats?.total_faculty}</div>
        </div>

        <div className="card" style={{ background: '#ecfdf5', borderColor: '#a7f3d0' }}>
          <div style={{ color: '#047857', fontSize: '0.8rem', fontWeight: 700 }}>Active Subjects</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#065f46', marginTop: '4px' }}>{stats?.total_subjects}</div>
        </div>

        <div className="card" style={{ background: '#f5f3ff', borderColor: '#ddd6fe' }}>
          <div style={{ color: '#6d28d9', fontSize: '0.8rem', fontWeight: 700 }}>System Attendance</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#5b21b6', marginTop: '4px' }}>
            {(stats?.total_attendance_records ?? 0) === 0 ? 'No classes yet' : `${stats?.overall_attendance_pct ?? 0}%`}
          </div>
        </div>

        <div className="card" style={{ background: '#fee2e2', borderColor: '#fca5a5' }}>
          <div style={{ color: '#b91c1c', fontSize: '0.8rem', fontWeight: 700 }}>Low Attendance Risk</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#991b1b', marginTop: '4px' }}>{stats?.low_attendance_students}</div>
        </div>
      </div>

      {/* Pre-Authorized Roster Management Section */}
      <div className="card" style={{ borderLeft: '5px solid var(--primary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <UserPlus size={22} color="var(--primary)" />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Pre-Authorize Student & Faculty Roster</h3>
        </div>
        <p style={{ fontSize: '0.88rem', color: '#64748b', marginBottom: '16px' }}>
          Add authorized emails and registration numbers. Students and faculty can ONLY register if their email & registration number have been added below by Admin.
        </p>

        {rosterMsg && (
          <div style={{
            background: rosterMsg.startsWith('Error') ? '#fee2e2' : '#ecfdf5',
            border: rosterMsg.startsWith('Error') ? '1px solid #fca5a5' : '1px solid #a7f3d0',
            color: rosterMsg.startsWith('Error') ? '#991b1b' : '#065f46',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '0.88rem',
            marginBottom: '16px'
          }}>
            {rosterMsg}
          </div>
        )}

        <form onSubmit={handleAddToRoster} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Role</label>
            <select className="form-control" value={rosterRole} onChange={(e) => setRosterRole(e.target.value)}>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>College Email</label>
            <input
              type="email"
              className="form-control"
              placeholder="e.g. user@klaso.edu"
              value={rosterEmail}
              onChange={(e) => setRosterEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>{rosterRole === 'student' ? 'Registration Number' : 'Faculty ID'}</label>
            <input
              type="text"
              className="form-control"
              placeholder={rosterRole === 'student' ? 'e.g. STU001' : 'e.g. FAC001'}
              value={rosterRegNo}
              onChange={(e) => setRosterRegNo(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Full Name</label>
            <input
              type="text"
              className="form-control"
              placeholder="Enter full name"
              value={rosterName}
              onChange={(e) => setRosterName(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Department</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Computer Science"
              value={rosterDept}
              onChange={(e) => setRosterDept(e.target.value)}
              required
            />
          </div>

          {rosterRole === 'student' && (
            <>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Year</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. 1st Year"
                  value={rosterYear}
                  onChange={(e) => setRosterYear(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Section</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Section A"
                  value={rosterSection}
                  onChange={(e) => setRosterSection(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {rosterRole === 'faculty' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Designation</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Assistant Professor"
                value={rosterDesignation}
                onChange={(e) => setRosterDesignation(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 0, justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" style={{ marginTop: '22px' }}>
              <Plus size={16} /> Pre-Authorize Roster Entry
            </button>
          </div>
        </form>

        {/* Pre-Authorized Roster Table */}
        <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '10px' }}>Pre-Authorized Campus Roster Entries</h4>
        <div className="table-responsive">
          <table className="klaso-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Reg / Faculty ID</th>
                <th>College Email</th>
                <th>Department</th>
                <th>Signup Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {roster.map(r => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.full_name}</td>
                  <td>
                    <span className="badge" style={{
                      background: r.role === 'faculty' ? '#fef3c7' : '#e0e7ff',
                      color: r.role === 'faculty' ? '#92400e' : '#3730a3',
                      textTransform: 'uppercase'
                    }}>
                      {r.role}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700 }}>{r.reg_no}</td>
                  <td>{r.email}</td>
                  <td>{r.department}</td>
                  <td>
                    <span className={`badge ${r.is_registered ? 'badge-good' : 'badge-warning'}`}>
                      {r.is_registered ? '✅ Registered' : '⏳ Pending Signup'}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      onClick={() => handleDeleteRoster(r.id)}
                      style={{ padding: '6px', color: '#ef4444', background: '#fee2e2', borderColor: '#fca5a5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Delete Entry"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subjects & A/B - C/D Slot Configurator */}
      <div className="card" style={{ borderLeft: '5px solid #7c3aed' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <Clock size={22} color="#7c3aed" />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>A/B & C/D Slot Timetable & Subjects</h3>
        </div>
        <p style={{ fontSize: '0.86rem', color: '#64748b', marginBottom: '16px' }}>
          Configure Subjects, assign them to Slots A, B, C, D with Faculty & Timings, and manage Rotation Start Date / Holidays.
          {rotationConfig?.today && (
            <> Today ({rotationConfig.today.day_name}): <strong>{rotationConfig.today.label}</strong>.</>
          )}
        </p>

        {/* Add Subject */}
        <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '8px' }}>1. Add Subject ({subjects.length} total)</h4>
        <form onSubmit={handleAddSubject} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '18px' }}>
          <input type="text" className="form-control" placeholder="Code (e.g. CS301)" value={subjCode} onChange={(e) => setSubjCode(e.target.value)} required />
          <input type="text" className="form-control" placeholder="Subject Name" value={subjName} onChange={(e) => setSubjName(e.target.value)} required />
          <input type="text" className="form-control" placeholder="Department" value={subjDept} onChange={(e) => setSubjDept(e.target.value)} />
          <input type="number" min="1" max="8" className="form-control" placeholder="Sem (1-8)" value={subjSem} onChange={(e) => setSubjSem(e.target.value)} />
          <button type="submit" className="btn btn-secondary"><Plus size={15} /> Add Subject</button>
        </form>

        {/* Assign Slot */}
        <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '8px' }}>2. Configure Slot (A / B / C / D)</h4>
        {slotMsg && (
          <div style={{ marginBottom: '10px', padding: '8px 12px', borderRadius: '8px', background: slotMsg.startsWith('Error') ? '#fee2e2' : '#ecfdf5', color: slotMsg.startsWith('Error') ? '#991b1b' : '#065f46', fontSize: '0.85rem' }}>
            {slotMsg}
          </div>
        )}
        <form onSubmit={handleSaveSlot} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '16px' }}>
          <select className="form-control" value={slotName} onChange={(e) => setSlotName(e.target.value)}>
            <option value="A">Slot A (Group A/B)</option>
            <option value="B">Slot B (Group A/B)</option>
            <option value="C">Slot C (Group C/D)</option>
            <option value="D">Slot D (Group C/D)</option>
          </select>
          <select className="form-control" value={slotSubjId} onChange={(e) => setSlotSubjId(e.target.value)}>
            <option value="">Select Subject</option>
            {subjects.map(s => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
          </select>
          <select className="form-control" value={slotFacultyId} onChange={(e) => setSlotFacultyId(e.target.value)}>
            <option value="">Select Faculty</option>
            {users.filter(u => u.role === 'faculty').map(f => <option key={f.id} value={f.id}>{f.full_name} ({f.reg_no})</option>)}
          </select>
          <input type="text" className="form-control" placeholder="Start (09:00 AM)" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} required />
          <input type="text" className="form-control" placeholder="End (10:00 AM)" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} required />
          <input type="text" className="form-control" placeholder="Room (Room 101)" value={slotRoom} onChange={(e) => setSlotRoom(e.target.value)} />
          <input type="text" className="form-control" placeholder="Section (Section A)" value={slotSection} onChange={(e) => setSlotSection(e.target.value)} />
          <button type="submit" className="btn btn-primary"><Plus size={15} /> Save Slot</button>
        </form>

        {slots.length > 0 && (
          <div className="table-responsive" style={{ marginBottom: '18px' }}>
            <table className="klaso-table">
              <thead>
                <tr>
                  <th>Slot</th>
                  <th>Subject</th>
                  <th>Faculty</th>
                  <th>Timing</th>
                  <th>Room</th>
                  <th>Section</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {slots.map(sl => (
                  <tr key={sl.id}>
                    <td><span className="badge" style={{ background: '#ede9fe', color: '#6d28d9' }}>Slot {sl.slot || '-'}</span></td>
                    <td style={{ fontWeight: 600 }}>{sl.subject_code} — {sl.subject_name}</td>
                    <td>{sl.faculty_name}</td>
                    <td>{sl.start_time} - {sl.end_time}</td>
                    <td>{sl.room_number} ({sl.building_name})</td>
                    <td>{sl.semester} • {sl.section}</td>
                    <td>
                      <button type="button" className="btn btn-secondary" onClick={() => handleDeleteSlot(sl.id)} style={{ padding: '4px 8px', color: '#ef4444' }}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Rotation Start Date & Holidays */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginTop: '12px' }}>
          <form onSubmit={handleSaveRotation} style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '8px' }}>3. Rotation Base Date</h4>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="date"
                className="form-control"
                style={{ flex: 1 }}
                value={rotationConfig.rotation_start_date || ''}
                onChange={(e) => setRotationConfig(prev => ({ ...prev, rotation_start_date: e.target.value }))}
                required
              />
              <select
                className="form-control"
                style={{ width: 'auto' }}
                value={rotationConfig.starting_group || 'AB'}
                onChange={(e) => setRotationConfig(prev => ({ ...prev, starting_group: e.target.value }))}
              >
                <option value="AB">Start with A / B</option>
                <option value="CD">Start with C / D</option>
              </select>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>

          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '8px' }}>4. Holidays (Skipped in Rotation)</h4>
            <form onSubmit={handleAddHoliday} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <input type="date" className="form-control" style={{ flex: 1 }} value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} required />
              <input type="text" className="form-control" style={{ flex: 1 }} placeholder="Holiday description" value={holidayDesc} onChange={(e) => setHolidayDesc(e.target.value)} />
              <button type="submit" className="btn btn-secondary">Add</button>
            </form>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {holidays.length === 0 ? (
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No holidays added.</span>
              ) : holidays.map(h => (
                <span key={h.id} className="badge badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {h.date}: {h.description}
                  <button type="button" onClick={() => handleDeleteHoliday(h.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#991b1b', fontWeight: 800 }}>×</button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Email Domain Control Section */}
      <div className="card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '6px' }}>Authorized Email Domain Whitelist</h3>
        <p style={{ fontSize: '0.88rem', color: '#64748b', marginBottom: '16px' }}>
          Only email domains listed below are accepted by Klaso signup validation.
        </p>

        <form onSubmit={handleAddDomain} style={{ display: 'flex', gap: '10px', maxWidth: '480px', marginBottom: '16px' }}>
          <input
            type="text"
            className="form-control"
            placeholder="e.g. klaso.edu"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
            <Plus size={16} /> Add Domain
          </button>
        </form>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {domains.map(d => (
            <span key={d.id} className="badge badge-good" style={{ padding: '6px 14px', fontSize: '0.85rem' }}>
              <CheckCircle2 size={14} /> @{d.domain}
            </span>
          ))}
        </div>
      </div>

      {/* User Accounts Management */}
      <div className="card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px' }}>Active Campus User Accounts Roster</h3>
        <div className="table-responsive">
          <table className="klaso-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Reg / ID</th>
                <th>Department</th>
                <th>Attendance</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 600 }}>{u.full_name}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className="badge" style={{
                      background: u.role === 'admin' ? '#fee2e2' : u.role === 'faculty' ? '#fef3c7' : '#e0e7ff',
                      color: u.role === 'admin' ? '#991b1b' : u.role === 'faculty' ? '#92400e' : '#3730a3',
                      textTransform: 'uppercase'
                    }}>
                      {u.role}
                    </span>
                  </td>
                  <td>{u.reg_no || '-'}</td>
                  <td>{u.department || 'Not specified'}</td>
                  <td>
                    {u.role === 'student' ? (
                      (u.total_classes || 0) === 0 ? (
                        <span style={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 600 }}>No classes yet</span>
                      ) : (
                        <span
                          className={`badge ${u.is_low_attendance ? 'badge-critical' : 'badge-good'}`}
                          title={`${u.attended_classes}/${u.total_classes} classes`}
                        >
                          {u.overall_attendance_percentage}% ({u.attended_classes}/{u.total_classes})
                        </span>
                      )
                    ) : (
                      <span style={{ color: '#94a3b8' }}>—</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${u.is_active ? 'badge-good' : 'badge-critical'}`}>
                      {u.is_active ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      onClick={() => handleToggleUserStatus(u.id)}
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
