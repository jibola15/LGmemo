import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';

export default function AllMemos() {
  const [memos, setMemos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/memos').then(r => setMemos(r.data)).finally(() => setLoading(false));
  }, []);

  const filtered = memos.filter(m =>
    m.subject.toLowerCase().includes(search.toLowerCase()) ||
    m.sender?.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <h1>📋 All Memos</h1>
        <input
          type="text" placeholder="Search subject or sender…"
          value={search} onChange={e => setSearch(e.target.value)}
          style={{ padding: '.45rem .8rem', borderRadius: '6px', border: '1.5px solid #d1d5db', fontSize: '.88rem', width: '240px' }}
        />
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <p style={{ padding: '1.5rem', color: '#94a3b8' }}>Loading…</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>From</th>
                <th>To</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(m => (
                <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/memos/${m.id}`)}>
                  <td><strong>{m.subject}</strong></td>
                  <td>{m.sender?.name}</td>
                  <td>{m.recipients.map(r => r.name).join(', ')}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '.8rem', color: '#64748b' }}>
                    {new Date(m.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
