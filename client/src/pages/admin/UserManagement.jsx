import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/axios';

// ── Signature File Picker ─────────────────────────────────────────────────────
function SignaturePad({ onChange, initialValue = '' }) {
  const [preview, setPreview] = useState(initialValue);
  const inputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPreview(ev.target.result);
      onChange(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const clear = () => {
    setPreview('');
    onChange('');
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        style={{ fontSize: '.88rem' }}
      />
      {preview && (
        <div style={{ marginTop: '.5rem', display: 'inline-block' }}>
          <img
            src={preview}
            alt="Signature preview"
            style={{ maxHeight: 80, maxWidth: '100%', border: '1px solid #e2e8f0', borderRadius: 4, background: '#fff', padding: 4 }}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ marginLeft: '.5rem', verticalAlign: 'top' }}
            onClick={clear}
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

const EMPTY_FORM = { name: '', username: '', department: '', designation: '', role: 'user', signature: '' };
const NEW_DEPT_VALUE = '__new__';

// ── Department picker ─────────────────────────────────────────────────────────
// Shows a <select> of existing departments + "Add new…" option.
// When "Add new…" is chosen an inline text input appears.
function DeptSelect({ value, onChange, departments }) {
  // If the current value is set but not in the known list we start in "new" mode
  const isKnown = !value || departments.includes(value);
  const [mode, setMode]       = useState(isKnown ? 'select' : 'new');
  const [newDept, setNewDept] = useState(isKnown ? '' : value);
  const newInputRef = useRef(null);

  // Keep parent in sync when typing a new department
  const handleNewInput = (e) => {
    setNewDept(e.target.value);
    onChange(e.target.value);
  };

  const handleSelect = (e) => {
    const v = e.target.value;
    if (v === NEW_DEPT_VALUE) {
      setMode('new');
      setNewDept('');
      onChange('');
      setTimeout(() => newInputRef.current?.focus(), 0);
    } else {
      onChange(v);
    }
  };

  const cancelNew = () => {
    setMode('select');
    setNewDept('');
    onChange('');
  };

  if (mode === 'new') {
    return (
      <div style={{ display: 'flex', gap: '.4rem', alignItems: 'center' }}>
        <input
          ref={newInputRef}
          value={newDept}
          onChange={handleNewInput}
          placeholder="Type new department name…"
          style={{ flex: 1 }}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="Choose from existing"
          onClick={cancelNew}
          style={{ whiteSpace: 'nowrap' }}
        >
          ← Back
        </button>
      </div>
    );
  }

  return (
    <select value={value} onChange={handleSelect}>
      <option value="">— Select department —</option>
      {departments.map(d => (
        <option key={d} value={d}>{d}</option>
      ))}
      <option disabled style={{ color: '#cbd5e1' }}>──────────</option>
      <option value={NEW_DEPT_VALUE}>＋ Add new department…</option>
    </select>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function UserManagement() {
  const [users, setUsers]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editUser, setEditUser]   = useState(null);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState('');
  const [tempPass, setTempPass]   = useState('');
  const [resetResult, setResetResult] = useState(null);

  // Derive sorted unique department list from loaded users
  const departments = useMemo(() => {
    const set = new Set(users.map(u => u.department).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [users]);

  const load = () => {
    api.get('/users').then(r => setUsers(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openCreate = () => {
    setEditUser(null);
    setForm(EMPTY_FORM);
    setError('');
    setTempPass('');
    setShowModal(true);
  };

  const openEdit = (u) => {
    setEditUser(u);
    setForm({
      name:        u.name,
      username:    u.username,
      department:  u.department || '',
      designation: u.designation || '',
      role:        u.role,
      signature:   u.signature || '',
    });
    setError('');
    setTempPass('');
    setShowModal(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editUser) {
        await api.put(`/users/${editUser.id}`, form);
        setShowModal(false);
      } else {
        const { data } = await api.post('/users', form);
        setTempPass(data.tempPassword);
      }
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const deleteUser = async (u) => {
    if (!confirm(`Delete user "${u.name}"? This will also delete all their memos.`)) return;
    await api.delete(`/users/${u.id}`);
    load();
  };

  const resetPassword = async (u) => {
    if (!confirm(`Reset password for "${u.name}"?`)) return;
    const { data } = await api.post(`/users/${u.id}/reset-password`);
    setResetResult({ name: u.name, tempPassword: data.tempPassword });
  };

  const handleNameChange = (e) => {
    const name = e.target.value;
    if (!editUser && !form.username) {
      setForm(prev => ({ ...prev, name, username: name.toLowerCase().replace(/\s+/g, '_') }));
    } else {
      setForm(prev => ({ ...prev, name }));
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>👥 Manage Users</h1>
        <button className="btn btn-primary" onClick={openCreate}>+ New User</button>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <p style={{ padding: '1.5rem', color: '#94a3b8' }}>Loading…</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Designation</th>
                <th>Department</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td style={{ color: '#64748b' }}>@{u.username}</td>
                  <td>{u.designation || <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                  <td>{u.department || <span style={{ color: '#cbd5e1' }}>—</span>}</td>
                  <td><span className={`badge badge-${u.role}`}>{u.role}</span></td>
                  <td>
                    {u.must_change_password
                      ? <span className="badge" style={{ background: '#fee2e2', color: '#991b1b' }}>Temp pwd</span>
                      : <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>Active</span>
                    }
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '.4rem' }}>
                      <button className="btn btn-outline btn-sm" onClick={() => openEdit(u)}>Edit</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => resetPassword(u)}>Reset Pwd</button>
                      <button className="btn btn-danger btn-sm" onClick={() => deleteUser(u)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Create / Edit Modal ── */}
      {showModal && (
        <div
          className="modal-overlay"
          onClick={e => { if (e.target === e.currentTarget && !tempPass) setShowModal(false); }}
        >
          <div className="modal">
            <h2>{editUser ? 'Edit User' : 'Create New User'}</h2>

            {tempPass ? (
              <>
                <p className="success-msg" style={{ marginBottom: '1rem' }}>
                  User created successfully!
                </p>
                <div className="temp-pass-box">
                  <p>Share this temporary password with the user:</p>
                  <strong>{tempPass}</strong>
                  <p style={{ marginTop: '.4rem' }}>The user will be required to change it on first login.</p>
                </div>
                <div className="modal-actions">
                  <button className="btn btn-primary" onClick={() => setShowModal(false)}>Done</button>
                </div>
              </>
            ) : (
              <form onSubmit={save}>
                {/* Full Name */}
                <div className="form-group">
                  <label>Full Name <span style={{ color: '#dc2626' }}>*</span></label>
                  <input
                    value={form.name}
                    onChange={handleNameChange}
                    required placeholder="e.g. Jane Doe"
                  />
                </div>

                {/* Username */}
                <div className="form-group">
                  <label>Username <span style={{ color: '#dc2626' }}>*</span></label>
                  <div style={{ position: 'relative' }}>
                    <span style={{
                      position: 'absolute', left: '.75rem', top: '50%',
                      transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none',
                    }}>@</span>
                    <input
                      value={form.username}
                      onChange={e => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '_') })}
                      required placeholder="jane_doe"
                      style={{ paddingLeft: '1.8rem' }}
                      disabled={!!editUser}
                    />
                  </div>
                  {!editUser && (
                    <span style={{ fontSize: '.75rem', color: '#94a3b8' }}>
                      Used to log in. Spaces become underscores.
                    </span>
                  )}
                </div>

                {/* Designation */}
                <div className="form-group">
                  <label>Designation</label>
                  <input
                    value={form.designation}
                    onChange={e => setForm({ ...form, designation: e.target.value })}
                    placeholder="e.g. Senior Accountant, Project Manager"
                  />
                </div>

                {/* Department — smart dropdown */}
                <div className="form-group">
                  <label>Department</label>
                  {/* Re-mount DeptSelect when modal opens so its internal mode resets */}
                  <DeptSelect
                    key={showModal + String(editUser?.id)}
                    value={form.department}
                    onChange={val => setForm(prev => ({ ...prev, department: val }))}
                    departments={departments}
                  />
                  {form.department && !departments.includes(form.department) && (
                    <span style={{ fontSize: '.75rem', color: '#0ea5e9', marginTop: '.2rem' }}>
                      ✦ New department — will be created on save
                    </span>
                  )}
                </div>

                {/* Role */}
                <div className="form-group">
                  <label>Role</label>
                  <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {/* Signature */}
                <div className="form-group">
                  <label>Signature <span style={{ fontWeight: 400, color: '#94a3b8' }}>(optional — select image file)</span></label>
                  <SignaturePad
                    key={editUser?.id ?? 'new'}
                    initialValue={form.signature}
                    onChange={sig => setForm(prev => ({ ...prev, signature: sig }))}
                  />
                </div>

                {error && <p className="error-msg">{error}</p>}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving…' : editUser ? 'Save Changes' : 'Create User'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Password reset result ── */}
      {resetResult && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>Password Reset</h2>
            <p style={{ marginBottom: '1rem', fontSize: '.88rem' }}>
              New temporary password for <strong>{resetResult.name}</strong>:
            </p>
            <div className="temp-pass-box">
              <strong>{resetResult.tempPassword}</strong>
              <p style={{ marginTop: '.4rem' }}>The user must change it on next login.</p>
            </div>
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => setResetResult(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
