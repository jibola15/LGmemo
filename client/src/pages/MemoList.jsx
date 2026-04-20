import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function MemoList() {
  const location = useLocation();
  const box = location.pathname.includes('sent') ? 'sent' : 'inbox';
  const { user } = useAuth();
  const navigate = useNavigate();
  const [memos, setMemos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/memos/${box}`)
      .then(r => setMemos(r.data))
      .finally(() => setLoading(false));
  }, [box]);

  const title = box === 'inbox' ? '📥 Inbox' : '📤 Sent';

  return (
    <div>
      <div className="page-header">
        <h1>{title}</h1>
        <button className="btn btn-primary btn-sm" onClick={() => navigate('/memos/compose')}>
          ✏️ New Memo
        </button>
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading && <p style={{ padding: '1.5rem', color: '#94a3b8' }}>Loading…</p>}
        {!loading && memos.length === 0 && (
          <p style={{ padding: '1.5rem', color: '#94a3b8', fontSize: '.88rem' }}>
            {box === 'inbox' ? 'Your inbox is empty.' : 'No sent memos yet.'}
          </p>
        )}
        {!loading && memos.map(memo => {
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
                  {isUnread && (
                    <span className="badge badge-unread" style={{ marginRight: '.4rem' }}>New</span>
                  )}
                  {memo.subject}
                </div>
                <div className="memo-item-meta">
                  {isSender
                    ? `To: ${memo.recipients.map(r => r.name).join(', ')}`
                    : `From: ${memo.sender?.name}`}
                  {' · '}
                  {new Date(memo.created_at).toLocaleString()}
                </div>
                <div className="memo-item-preview">{memo.body}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
