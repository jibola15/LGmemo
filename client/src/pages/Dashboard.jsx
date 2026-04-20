import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ inbox: 0, sent: 0, unread: 0, total: 0 });
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/memos/inbox'),
      api.get('/memos/sent'),
    ]).then(([inboxRes, sentRes]) => {
      const inbox = inboxRes.data;
      const sent = sentRes.data;
      const unread = inbox.filter(m => {
        const me = m.recipients.find(r => r.id === user.id);
        return me && !me.read_at;
      });
      setStats({
        inbox: inbox.length,
        sent: sent.length,
        unread: unread.length,
        total: inbox.length + sent.length,
      });
      // 5 most recent across both
      const all = [...inbox, ...sent]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 5);
      setRecent(all);
    }).finally(() => setLoading(false));
  }, [user.id]);

  if (loading) return <p>Loading…</p>;

  return (
    <div>
      <div className="page-header">
        <h1>Welcome back, {user.name.split(' ')[0]} 👋</h1>
      </div>

      <div className="stats-row">
        <div className="stat-card">
          <div className="value">{stats.inbox}</div>
          <div className="label">Total Received</div>
        </div>
        <div className="stat-card">
          <div className="value" style={{ color: stats.unread ? '#dc2626' : '#2563eb' }}>
            {stats.unread}
          </div>
          <div className="label">Unread</div>
        </div>
        <div className="stat-card">
          <div className="value">{stats.sent}</div>
          <div className="label">Sent</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <strong>Recent Memos</strong>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('/memos/inbox')}>
            View All
          </button>
        </div>
        {recent.length === 0 ? (
          <p style={{ color: '#94a3b8', fontSize: '.88rem' }}>No memos yet.</p>
        ) : (
          recent.map(memo => {
            const isSender = memo.from_id === user.id;
            const me = memo.recipients.find(r => r.id === user.id);
            const isUnread = !isSender && me && !me.read_at;
            return (
              <div
                key={memo.id}
                className={`memo-item ${isUnread ? 'unread' : ''}`}
                onClick={() => navigate(`/memos/${memo.id}`)}
              >
                <div className="memo-item-body">
                  <div className="memo-item-subject">
                    {isUnread && <span className="badge badge-unread" style={{ marginRight: '.4rem' }}>New</span>}
                    {memo.subject}
                  </div>
                  <div className="memo-item-meta">
                    {isSender
                      ? `To: ${memo.recipients.map(r => r.name).join(', ')}`
                      : `From: ${memo.sender?.name}`}
                    {' · '}
                    {new Date(memo.created_at).toLocaleDateString()}
                  </div>
                  <div className="memo-item-preview">{memo.body}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
