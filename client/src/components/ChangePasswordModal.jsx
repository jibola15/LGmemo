import { useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function ChangePasswordModal({ forced = false, onClose }) {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password !== form.confirm) {
      return setError('New passwords do not match');
    }
    if (form.new_password.length < 6) {
      return setError('Password must be at least 6 characters');
    }
    try {
      setLoading(true);
      await api.post('/auth/change-password', {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      await refreshUser();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <h2>{forced ? '🔐 Set Your New Password' : 'Change Password'}</h2>
        {forced && (
          <p style={{ marginBottom: '1rem', fontSize: '.88rem', color: '#92400e', background: '#fffbeb', padding: '.75rem', borderRadius: '6px' }}>
            You are using a temporary password. Please set a new password to continue.
          </p>
        )}
        <form onSubmit={submit}>
          <div className="form-group">
            <label>Current / Temporary Password</label>
            <input
              type="password" name="current_password"
              value={form.current_password} onChange={handle} required
              placeholder="Enter current password"
            />
          </div>
          <div className="form-group">
            <label>New Password</label>
            <input
              type="password" name="new_password"
              value={form.new_password} onChange={handle} required
              placeholder="At least 6 characters"
            />
          </div>
          <div className="form-group">
            <label>Confirm New Password</label>
            <input
              type="password" name="confirm"
              value={form.confirm} onChange={handle} required
              placeholder="Repeat new password"
            />
          </div>
          {error && <p className="error-msg">{error}</p>}
          <div className="modal-actions">
            {!forced && (
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Saving…' : 'Set Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
