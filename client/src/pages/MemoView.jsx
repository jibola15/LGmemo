import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

// ── tiny helpers ──────────────────────────────────────────────────
function fileIcon(mime = "") {
  if (mime.startsWith("image/")) return "🖼️";
  if (mime === "application/pdf") return "📄";
  if (mime.includes("word") || mime.includes("document")) return "📝";
  if (mime.includes("sheet") || mime.includes("excel")) return "📊";
  if (mime.includes("zip") || mime.includes("compressed")) return "🗜️";
  return "📎";
}
function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(dateStr).toLocaleDateString();
}

// ── Inline checkbox used in forward modal ────────────────────────
function Checkbox({ checked, indeterminate, onChange }) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      style={{
        width: 17,
        height: 17,
        borderRadius: 3,
        flexShrink: 0,
        cursor: "pointer",
        border: `2px solid ${checked || indeterminate ? "#3b82f6" : "#d1d5db"}`,
        background: checked ? "#3b82f6" : indeterminate ? "#bfdbfe" : "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}>
      {checked && (
        <svg width="9" height="7" viewBox="0 0 10 8" fill="none">
          <path
            d="M1 4l2.5 2.5L9 1"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {!checked && indeterminate && (
        <div
          style={{
            width: 7,
            height: 2,
            background: "#3b82f6",
            borderRadius: 1,
          }}
        />
      )}
    </div>
  );
}

// ── Forward modal (self-contained recipient picker) ──────────────
function ForwardModal({ memoId, onClose, onSent }) {
  const { user } = useAuth();
  const [allUsers, setAllUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [dropOpen, setDropOpen] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const dropRef = useRef(null);

  useEffect(() => {
    api.get("/users/list").then((r) => setAllUsers(r.data));
  }, []);

  useEffect(() => {
    const h = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) {
        setDropOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const grouped = useMemo(() => {
    const map = {};
    allUsers.forEach((u) => {
      const d = u.department?.trim() || "No Department";
      if (!map[d]) map[d] = [];
      map[d].push(u);
    });
    return Object.entries(map).sort(([a], [b]) => {
      if (a === "No Department") return 1;
      if (b === "No Department") return -1;
      return a.localeCompare(b);
    });
  }, [allUsers]);

  const filtered = useMemo(() => {
    if (!search) return grouped;
    const q = search.toLowerCase();
    return grouped
      .map(([d, us]) => [
        d,
        us.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q) ||
            (u.designation || "").toLowerCase().includes(q),
        ),
      ])
      .filter(([, us]) => us.length > 0);
  }, [grouped, search]);

  const selSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const toggle = (id) =>
    setSelectedIds((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );
  const toggleDept = (us) => {
    const ids = us.map((u) => u.id);
    const all = ids.every((id) => selSet.has(id));
    setSelectedIds((p) =>
      all ? p.filter((id) => !ids.includes(id)) : [...new Set([...p, ...ids])],
    );
  };
  const deptState = (us) => {
    const ids = us.map((u) => u.id);
    const n = ids.filter((id) => selSet.has(id)).length;
    if (n === 0) return "none";
    if (n === ids.length) return "all";
    return "partial";
  };

  const send = async () => {
    setSending(true);
    setError("");
    const body = note.trim()
      ? note.trim()
      : `Approved by ${user.name} on ${new Date().toLocaleString()}`;
    try {
      // Always post an approval comment on the original memo
      const { data: newComment } = await api.post(`/memos/${memoId}/comments`, {
        body,
      });

      if (selectedIds.length > 0) {
        await api.post(`/memos/${memoId}/forward`, {
          recipient_ids: selectedIds,
        });
      }

      onSent(newComment);
    } catch (err) {
      setError(err.response?.data?.message || "Approval failed");
    } finally {
      setSending(false);
    }
  };

  const selectedUsers = allUsers.filter((u) => selSet.has(u.id));

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}>
      <div className="modal" style={{ maxWidth: 500 }}>
        <h2>✅ Approve Memo</h2>

        {/* Recipient chips */}
        {selectedUsers.length > 0 && (
          <div className="recipient-list" style={{ marginBottom: ".5rem" }}>
            {selectedUsers.map((u) => (
              <span key={u.id} className="recipient-chip">
                @{u.username}
                <button type="button" onClick={() => toggle(u.id)}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Grouped dropdown */}
        <div
          ref={dropRef}
          style={{ position: "relative", marginBottom: "1rem" }}>
          <input
            placeholder={
              dropOpen ? "Filter staff…" : "Click to select recipients…"
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setDropOpen(true)}
            style={{
              width: "100%",
              padding: ".5rem .75rem",
              border: "1.5px solid #d1d5db",
              borderRadius: 6,
              fontSize: ".88rem",
            }}
          />
          {dropOpen && (
            <div
              style={{
                position: "absolute",
                top: "calc(100% + 4px)",
                left: 0,
                right: 0,
                border: "1.5px solid #d1d5db",
                borderRadius: 8,
                background: "#fff",
                boxShadow: "0 4px 16px rgba(0,0,0,.1)",
                maxHeight: 220,
                overflowY: "auto",
                zIndex: 300,
              }}>
              {filtered.length === 0 ? (
                <p
                  style={{
                    padding: ".65rem 1rem",
                    fontSize: ".85rem",
                    color: "#94a3b8",
                  }}>
                  No staff found
                </p>
              ) : (
                filtered.map(([dept, deptUsers]) => {
                  const ds = deptState(deptUsers);
                  return (
                    <div key={dept}>
                      {/* dept header */}
                      <div
                        onClick={() => toggleDept(deptUsers)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: ".5rem",
                          padding: ".35rem .75rem",
                          background: "#f8fafc",
                          cursor: "pointer",
                          borderTop: "1px solid #f1f5f9",
                          position: "sticky",
                          top: 0,
                          zIndex: 1,
                        }}>
                        <Checkbox
                          checked={ds === "all"}
                          indeterminate={ds === "partial"}
                          onChange={() => toggleDept(deptUsers)}
                        />
                        <span
                          style={{
                            fontSize: ".71rem",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: ".06em",
                            color: "#475569",
                            flex: 1,
                          }}>
                          {dept}
                        </span>
                        <span
                          style={{
                            fontSize: ".71rem",
                            color: "#94a3b8",
                            background: "#e2e8f0",
                            borderRadius: 10,
                            padding: ".1rem .4rem",
                            fontWeight: 600,
                          }}>
                          {deptUsers.length}
                        </span>
                      </div>
                      {/* users */}
                      {deptUsers.map((u) => {
                        const checked = selSet.has(u.id);
                        return (
                          <div
                            key={u.id}
                            onClick={() => toggle(u.id)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: ".6rem",
                              padding: ".45rem 1rem",
                              cursor: "pointer",
                              background: checked ? "#eff6ff" : "transparent",
                              borderLeft: `3px solid ${checked ? "#3b82f6" : "transparent"}`,
                            }}
                            onMouseEnter={(e) => {
                              if (!checked)
                                e.currentTarget.style.background = "#f8fafc";
                            }}
                            onMouseLeave={(e) => {
                              if (!checked)
                                e.currentTarget.style.background = checked
                                  ? "#eff6ff"
                                  : "transparent";
                            }}>
                            <Checkbox
                              checked={checked}
                              onChange={() => toggle(u.id)}
                            />
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: "50%",
                                flexShrink: 0,
                                background: checked ? "#2563eb" : "#e2e8f0",
                                color: checked ? "#fff" : "#64748b",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: ".75rem",
                                fontWeight: 700,
                              }}>
                              {u.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div
                                style={{
                                  fontWeight: 600,
                                  fontSize: ".86rem",
                                  color: "#1e293b",
                                }}>
                                {u.name}{" "}
                                <span
                                  style={{ fontWeight: 400, color: "#64748b" }}>
                                  @{u.username}
                                </span>
                              </div>
                              {u.designation && (
                                <div
                                  style={{
                                    fontSize: ".75rem",
                                    color: "#94a3b8",
                                  }}>
                                  {u.designation}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Optional note */}
        <div className="form-group">
          <label
            style={{ fontSize: ".85rem", fontWeight: 500, color: "#374151" }}>
            Add a note{" "}
            <span style={{ fontWeight: 400, color: "#94a3b8" }}>
              (optional)
            </span>
          </label>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="optional note to accompany your approval"
            style={{
              padding: ".55rem .8rem",
              border: "1.5px solid #d1d5db",
              borderRadius: 6,
              fontSize: ".88rem",
              resize: "vertical",
              fontFamily: "inherit",
            }}
          />
        </div>

        {error && <p className="error-msg">{error}</p>}
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={send} disabled={sending}>
            {sending ? "Approving…" : "✅ Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main MemoView ────────────────────────────────────────────────
export default function MemoView() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [memo, setMemo] = useState(null);
  const [loading, setLoading] = useState(true);

  const [previewUrl, setPreviewUrl] = useState(null);
  const [downloading, setDownloading] = useState({});

  const [showForward, setShowForward] = useState(false);

  const commentsEndRef = useRef(null);

  useEffect(() => {
    api
      .get(`/memos/${id}`)
      .then((r) => setMemo(r.data))
      .catch(() => navigate(-1))
      .finally(() => setLoading(false));
  }, [id]);

  // Scroll to bottom of comments when new one is added
  useEffect(() => {
    if (memo?.comments?.length)
      commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [memo?.comments?.length]);

  const downloadFile = async (a) => {
    if (downloading[a.stored_name]) return;
    setDownloading((prev) => ({ ...prev, [a.stored_name]: true }));
    try {
      const res = await api.get(`/memos/download/${a.stored_name}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = a.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert("Download failed.");
    } finally {
      setDownloading((prev) => ({ ...prev, [a.stored_name]: false }));
    }
  };

  const viewImage = async (a) => {
    try {
      const res = await api.get(`/memos/download/${a.stored_name}`, {
        responseType: "blob",
      });
      setPreviewUrl({
        url: URL.createObjectURL(res.data),
        name: a.original_name,
      });
    } catch {
      alert("Could not load preview.");
    }
  };

  const printMemo = () => {
    const senderName = memo.sender?.name || "";
    const senderDesig = memo.sender?.designation || "";
    const senderDept = memo.sender?.department || "";
    const recipientLines = memo.recipients
      .map((r) => r.designation || r.name)
      .join(", ");
    const ref = memo.reference || `REF/${memo.message_id || memo.id}`;
    const dateStr = new Date(memo.created_at).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const attachmentList = memo.attachments?.length
      ? memo.attachments.map((a) => `<li>${a.original_name}</li>`).join("")
      : "";
    const commentList = memo.comments?.length
      ? memo.comments
          .map(
            (c) =>
              `<div class="comment">
            <p>${c.body}
            <strong>${c.author_name || "Unknown"}</strong>
            <span class="time">${new Date(c.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "numeric", year: "numeric" })}</span></p>
          </div>`,
          )
          .join("")
      : "";
    const signatureImg = memo.signature
      ? `<img src="${memo.signature}" alt="Signature" style="max-height:60px;max-width:200px;display:block;margin-bottom:6px;">`
      : "<p>__________________________</p>";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${memo.subject}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; font-size: 13px; color: #111; }
    h1, h2 { text-align: center; margin: 0; }
    h1 { font-size: 1.2rem; }
    h2 { font-size: 1rem; font-weight: normal; }
    .header-table { width: 100%; margin-top: 20px; border-collapse: collapse; }
    .header-table td { vertical-align: top; padding: 5px 10px; }
    .section-title { text-align: center; font-weight: bold; text-decoration: underline; margin-top: 20px; font-size: 1rem; }
    .content { margin-top: 15px; white-space: pre-wrap; line-height: 1.7; }
    .signature { margin-top: 40px; }
    .attachments { margin-top: 24px; }
    .attachments h3 { font-size: .85rem; text-transform: uppercase; letter-spacing: .05em; color: #555; margin-bottom: 6px; }
    .attachments ul { margin: 0; padding-left: 18px; }
    .comments { margin-top: 24px; }
    .comments h3 { font-size: .85rem; text-transform: uppercase; letter-spacing: .05em; color: #555; margin-bottom: 10px; }
    .comment { border-left: 3px solid #333; padding: 6px 10px; margin-bottom: 10px; }
    .comment .time { color: #666; font-size: .78rem; }
    .comment p { margin: 4px 0 0; }
    @media print { body { margin: 20px; } }
  </style>
</head>
<body>
  <h1>Ikeja Local Government</h1>
  <h2>Memorandum</h2>

  <table class="header-table">
    <tr>
      <td>
        <strong>From:</strong> ${senderDesig}<br>
       
        Ikeja Local Government
      </td>
      <td>
        <strong>To:</strong> ${recipientLines}<br>
      
      </td>
    </tr>
    <tr>
      <td><strong>Ref:</strong> ${ref}</td>
      <td><strong>Date:</strong> ${dateStr}</td>
    </tr>
  </table>

  <div class="section-title">${memo.subject}</div>

  <div class="content">${memo.body.replace(/\n/g, "<br>")}</div>

  ${attachmentList ? `<div class="attachments"><h3>Attachments</h3><ul>${attachmentList}</ul></div>` : ""}

  <div class="signature">
    ${signatureImg}
    <p><strong>${senderName}</strong>${senderDesig ? "<br>" + senderDesig : ""}</p>
  </div>

  ${commentList ? `<div class="comments"><h3>Notes</h3>${commentList}</div>` : ""}
</body>
</html>`;

    const win = window.open("", "_blank");
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const isNewsletter = memo?.subject?.startsWith("Newsletter:");

  const readAndSign = async () => {
    const body = `Read and Acknowledged`;
    try {
      const { data: newComment } = await api.post(`/memos/${id}/comments`, {
        body,
      });
      setMemo((prev) => ({
        ...prev,
        comments: [...(prev.comments || []), newComment],
      }));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to sign.");
    }
  };

  if (loading) return <p>Loading…</p>;
  if (!memo) return null;

  return (
    <div className="memo-view">
      {/* ── Header bar ── */}
      <div className="page-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <div style={{ display: "flex", gap: ".5rem" }}>
          {!isNewsletter && (
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setShowForward(true)}>
              Comment
            </button>
          )}
          {isNewsletter && (
            <button className="btn btn-primary btn-sm" onClick={readAndSign}>
              ✍️ Read/Sign
            </button>
          )}
          <button className="btn btn-outline btn-sm" onClick={printMemo}>
            🖨️ Print
          </button>
        </div>
      </div>

      <>
        {/* ── Memo card ── */}
        <div className="card">
          <div className="memo-view-header">
            <h2>{memo.subject}</h2>
            <div className="memo-view-meta">
              <strong>From:</strong> {memo.sender?.name}
              {memo.sender?.designation && ` · ${memo.sender.designation}`}
              {" · "}
              <strong>To:</strong>{" "}
              {memo.recipients.map((r) => r.name).join(", ")}
              <br />
              <strong>Date:</strong>{" "}
              {new Date(memo.created_at).toLocaleString()}
            </div>
            <div
              style={{
                marginTop: ".6rem",
                display: "flex",
                gap: ".4rem",
                flexWrap: "wrap",
              }}>
              {memo.recipients.map((r) => (
                <span
                  key={r.id}
                  className="recipient-chip"
                  style={{ cursor: "default" }}>
                  {r.name}
                  {r.read_at && (
                    <span
                      title={`Read ${new Date(r.read_at).toLocaleString()}`}>
                      ✓
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="memo-view-body">{memo.body}</div>

          {/* Sender signature */}
          {memo.signature && (
            <div
              style={{
                marginTop: "1.2rem",
                borderTop: "1px solid #e2e8f0",
                paddingTop: "1rem",
              }}>
              <div
                style={{
                  fontSize: ".78rem",
                  fontWeight: 600,
                  color: "#64748b",
                  marginBottom: ".5rem",
                  textTransform: "uppercase",
                  letterSpacing: ".05em",
                }}>
                Signature
              </div>
              <img
                src={memo.signature}
                alt="Sender signature"
                style={{
                  maxHeight: 80,
                  maxWidth: 300,
                  display: "block",
                  border: "1px solid #e2e8f0",
                  borderRadius: 4,
                  background: "#fff",
                  padding: 4,
                }}
              />
            </div>
          )}

          {/* Attachments */}
          {memo.attachments?.length > 0 && (
            <div
              style={{
                marginTop: "1.2rem",
                borderTop: "1px solid #e2e8f0",
                paddingTop: "1rem",
              }}>
              <div
                style={{
                  fontSize: ".78rem",
                  fontWeight: 600,
                  color: "#64748b",
                  marginBottom: ".5rem",
                  textTransform: "uppercase",
                  letterSpacing: ".05em",
                }}>
                📎 Attachments ({memo.attachments.length})
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: ".35rem",
                }}>
                {memo.attachments.map((a) => {
                  const isImage = a.mimetype.startsWith("image/");
                  return (
                    <div
                      key={a.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: ".6rem",
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        borderRadius: "6px",
                        padding: ".45rem .75rem",
                      }}>
                      <span style={{ fontSize: "1.1rem" }}>
                        {fileIcon(a.mimetype)}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          fontSize: ".85rem",
                          color: "#374151",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}>
                        {a.original_name}
                      </span>
                      <span
                        style={{
                          fontSize: ".75rem",
                          color: "#94a3b8",
                          flexShrink: 0,
                        }}>
                        {formatBytes(a.size)}
                      </span>
                      {isImage && (
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => viewImage(a)}>
                          👁 View
                        </button>
                      )}
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => downloadFile(a)}
                        disabled={downloading[a.stored_name]}>
                        {downloading[a.stored_name] ? "…" : "↓ Download"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ── Comments thread ── */}
        <div style={{ marginTop: "1.5rem" }}>
          {/* Comment list */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: ".75rem",
              marginBottom: "1rem",
            }}>
            {memo.comments?.map((c) => {
              const isOwn = c.user_id === user.id;
              return (
                <div
                  key={c.id}
                  style={{
                    display: "flex",
                    gap: ".65rem",
                    alignItems: "flex-start",
                  }}>
                  {/* Avatar */}
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: "50%",
                      flexShrink: 0,
                      background: isOwn ? "#2563eb" : "#e2e8f0",
                      color: isOwn ? "#fff" : "#64748b",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: ".82rem",
                      fontWeight: 700,
                      marginTop: ".1rem",
                    }}>
                    {c.author_name.charAt(0).toUpperCase()}
                  </div>
                  {/* Bubble */}
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: ".5rem",
                        marginBottom: ".2rem",
                      }}>
                      <span
                        style={{
                          fontWeight: 600,
                          fontSize: ".86rem",
                          color: "#1e293b",
                        }}>
                        {c.author_name}
                      </span>
                      {c.author_designation && (
                        <span style={{ fontSize: ".75rem", color: "#94a3b8" }}>
                          {c.author_designation}
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: ".73rem",
                          color: "#cbd5e1",
                          marginLeft: "auto",
                        }}>
                        {timeAgo(c.created_at)}
                      </span>
                    </div>
                    <div
                      style={{
                        background: isOwn ? "#eff6ff" : "#f8fafc",
                        border: `1px solid ${isOwn ? "#bfdbfe" : "#e2e8f0"}`,
                        borderRadius: "0 8px 8px 8px",
                        padding: ".55rem .8rem",
                        fontSize: ".88rem",
                        color: "#374151",
                        lineHeight: 1.55,
                        whiteSpace: "pre-wrap",
                      }}>
                      {c.body}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={commentsEndRef} />
          </div>
        </div>
      </>

      {/* ── Image preview modal ── */}
      {previewUrl && (
        <div
          className="modal-overlay"
          onClick={() => {
            URL.revokeObjectURL(previewUrl.url);
            setPreviewUrl(null);
          }}>
          <div
            style={{
              maxWidth: "90vw",
              maxHeight: "90vh",
              background: "#fff",
              borderRadius: 10,
              overflow: "hidden",
              boxShadow: "0 10px 40px rgba(0,0,0,.3)",
            }}
            onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: ".75rem 1rem",
                borderBottom: "1px solid #e2e8f0",
              }}>
              <span
                style={{
                  fontSize: ".9rem",
                  fontWeight: 600,
                  color: "#1e293b",
                }}>
                {previewUrl.name}
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl.url);
                  setPreviewUrl(null);
                }}>
                ✕ Close
              </button>
            </div>
            <img
              src={previewUrl.url}
              alt={previewUrl.name}
              style={{
                display: "block",
                maxWidth: "90vw",
                maxHeight: "calc(90vh - 56px)",
                objectFit: "contain",
              }}
            />
          </div>
        </div>
      )}

      {/* ── Forward modal ── */}
      {showForward && (
        <ForwardModal
          memoId={id}
          onClose={() => setShowForward(false)}
          onSent={(newComment) => {
            setMemo((prev) => ({
              ...prev,
              comments: [...(prev.comments || []), newComment],
            }));
            setShowForward(false);
          }}
        />
      )}
    </div>
  );
}
