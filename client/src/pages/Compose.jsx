import { useEffect, useRef, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";

const MAX_FILE_MB = 3;

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function fileIcon(mime = "") {
  if (mime.startsWith("image/")) return "🖼️";
  if (mime === "application/pdf") return "📄";
  if (mime.includes("word") || mime.includes("document")) return "📝";
  if (mime.includes("sheet") || mime.includes("excel")) return "📊";
  if (mime.includes("zip") || mime.includes("compressed")) return "🗜️";
  return "📎";
}

// ── Small inline checkbox ──────────────────────────────────────────
function Checkbox({ checked, indeterminate = false, onChange }) {
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      style={{
        width: 18,
        height: 18,
        borderRadius: 4,
        flexShrink: 0,
        border: `2px solid ${checked || indeterminate ? "#3b82f6" : "#d1d5db"}`,
        background: checked ? "#3b82f6" : indeterminate ? "#bfdbfe" : "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
      }}>
      {checked && (
        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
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
            width: 8,
            height: 2,
            background: "#3b82f6",
            borderRadius: 1,
          }}
        />
      )}
    </div>
  );
}

export default function Compose() {
  const navigate = useNavigate();
  const [allUsers, setAllUsers] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [form, setForm] = useState({ reference: "", subject: "", body: "" });
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const dropdownRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    api.get("/users/list").then((r) => setAllUsers(r.data));
  }, []);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Derived data ─────────────────────────────────────────────────

  // Group users by department; ungrouped → 'No Department'
  const grouped = useMemo(() => {
    const map = {};
    allUsers.forEach((u) => {
      const dept = u.department?.trim() || "No Department";
      if (!map[dept]) map[dept] = [];
      map[dept].push(u);
    });
    // Sort departments alphabetically; keep 'No Department' last
    return Object.entries(map).sort(([a], [b]) => {
      if (a === "No Department") return 1;
      if (b === "No Department") return -1;
      return a.localeCompare(b);
    });
  }, [allUsers]);

  // Filter groups/users by search term
  const filteredGrouped = useMemo(() => {
    if (!search) return grouped;
    const q = search.toLowerCase();
    return grouped
      .map(([dept, users]) => [
        dept,
        users.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q) ||
            (u.designation || "").toLowerCase().includes(q) ||
            dept.toLowerCase().includes(q),
        ),
      ])
      .filter(([, users]) => users.length > 0);
  }, [grouped, search]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedUsers = allUsers.filter((u) => selectedSet.has(u.id));

  // ── Selection helpers ─────────────────────────────────────────────

  const toggle = (id) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const remove = (id) => setSelectedIds((prev) => prev.filter((x) => x !== id));

  const selectAllStaff = () => {
    const allIds = allUsers.map((u) => u.id);
    const allSelected = allIds.every((id) => selectedSet.has(id));
    setSelectedIds(allSelected ? [] : allIds);
  };

  const toggleDepartment = (deptUsers) => {
    const deptIds = deptUsers.map((u) => u.id);
    const allSelected = deptIds.every((id) => selectedSet.has(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !deptIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...deptIds])]);
    }
  };

  const deptState = (deptUsers) => {
    const ids = deptUsers.map((u) => u.id);
    const selected = ids.filter((id) => selectedSet.has(id));
    if (selected.length === 0) return "none";
    if (selected.length === ids.length) return "all";
    return "partial";
  };

  const allStaffState = () => {
    if (selectedIds.length === 0) return "none";
    if (selectedIds.length === allUsers.length) return "all";
    return "partial";
  };

  // ── Chip display: collapse large selections ───────────────────────
  const CHIP_LIMIT = 6;
  const visibleChips = selectedUsers.slice(0, CHIP_LIMIT);
  const hiddenCount = selectedUsers.length - CHIP_LIMIT;

  // ── File handling ─────────────────────────────────────────────────
  const addFiles = (incoming) => {
    setFileError("");
    const newFiles = [...files];
    for (const f of incoming) {
      if (f.size > MAX_FILE_MB * 1024 * 1024) {
        setFileError(`"${f.name}" exceeds ${MAX_FILE_MB} MB limit`);
        continue;
      }
      if (newFiles.find((x) => x.name === f.name && x.size === f.size))
        continue;
      newFiles.push(f);
    }
    setFiles(newFiles);
  };

  const removeFile = (i) =>
    setFiles((prev) => prev.filter((_, idx) => idx !== i));

  const handleDrop = (e) => {
    e.preventDefault();
    addFiles(Array.from(e.dataTransfer.files));
  };

  // ── Submit ────────────────────────────────────────────────────────
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (selectedIds.length === 0)
      return setError("Please select at least one recipient");
    try {
      setLoading(true);
      const fd = new FormData();
      fd.append("reference", form.reference);
      fd.append("subject", `Memo: ${form.subject}`);
      fd.append("body", form.body);
      fd.append("recipient_ids", JSON.stringify(selectedIds));
      files.forEach((f) => fd.append("attachments", f));
      const { data } = await api.post("/memos", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      navigate(`/memos/${data.id}`);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to send memo");
    } finally {
      setLoading(false);
    }
  };

  // ── Shared row style ──────────────────────────────────────────────
  const rowStyle = (checked) => ({
    display: "flex",
    alignItems: "center",
    gap: ".7rem",
    padding: ".5rem 1rem",
    cursor: "pointer",
    background: checked ? "#eff6ff" : "transparent",
    borderLeft: `3px solid ${checked ? "#3b82f6" : "transparent"}`,
    transition: "background .1s",
  });

  const state = allStaffState();

  return (
    <div style={{ maxWidth: "720px" }}>
      <div className="page-header">
        <h1>✏️ Compose Memo</h1>
      </div>

      <div className="card">
        <form onSubmit={submit}>
          {/* ── Recipients ── */}
          <div className="form-group">
            <label>
              Recipients <span style={{ color: "#dc2626" }}>*</span>
            </label>

            {/* Chips */}
            {selectedUsers.length > 0 && (
              <div className="recipient-list" style={{ marginBottom: ".5rem" }}>
                {visibleChips.map((u) => (
                  <span key={u.id} className="recipient-chip">
                    <span>@{u.username}</span>
                    {u.designation && (
                      <span style={{ fontWeight: 400, opacity: 0.8 }}>
                        {" "}
                        · {u.designation}
                      </span>
                    )}
                    <button type="button" onClick={() => remove(u.id)}>
                      ×
                    </button>
                  </span>
                ))}
                {hiddenCount > 0 && (
                  <span
                    className="recipient-chip"
                    style={{
                      background: "#e0e7ff",
                      borderColor: "#c7d2fe",
                      color: "#3730a3",
                    }}>
                    +{hiddenCount} more
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: ".15rem .5rem", fontSize: ".75rem" }}
                  onClick={() => setSelectedIds([])}>
                  Clear all
                </button>
              </div>
            )}

            {/* Input + dropdown */}
            <div ref={dropdownRef} style={{ position: "relative" }}>
              <input
                type="text"
                placeholder={
                  dropdownOpen
                    ? "Type to filter by name, username or designation…"
                    : "Click to select recipients…"
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setDropdownOpen(true)}
                style={{ width: "100%" }}
              />

              {dropdownOpen && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 4px)",
                    left: 0,
                    right: 0,
                    border: "1.5px solid #d1d5db",
                    borderRadius: "8px",
                    background: "#fff",
                    boxShadow: "0 6px 20px rgba(0,0,0,.12)",
                    maxHeight: "300px",
                    overflowY: "auto",
                    zIndex: 50,
                  }}>
                  {/* ── All Staff row ── */}
                  {!search && (
                    <div
                      onClick={selectAllStaff}
                      style={{
                        ...rowStyle(state === "all"),
                        borderBottom: "1.5px solid #f1f5f9",
                        background: state !== "none" ? "#eff6ff" : "#fafafa",
                        borderLeft: `3px solid ${state !== "none" ? "#3b82f6" : "transparent"}`,
                      }}>
                      <Checkbox
                        checked={state === "all"}
                        indeterminate={state === "partial"}
                        onChange={selectAllStaff}
                      />
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: "50%",
                          flexShrink: 0,
                          background: state !== "none" ? "#2563eb" : "#e2e8f0",
                          color: state !== "none" ? "#fff" : "#64748b",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: ".75rem",
                          fontWeight: 700,
                        }}>
                        ALL
                      </div>
                      <div>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: ".88rem",
                            color: "#1e293b",
                          }}>
                          All Staff
                        </div>
                        <div style={{ fontSize: ".75rem", color: "#94a3b8" }}>
                          {allUsers.length} staff member
                          {allUsers.length !== 1 ? "s" : ""}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Department groups ── */}
                  {filteredGrouped.length === 0 ? (
                    <p
                      style={{
                        padding: ".75rem 1rem",
                        fontSize: ".85rem",
                        color: "#94a3b8",
                      }}>
                      No staff found
                    </p>
                  ) : (
                    filteredGrouped.map(([dept, deptUsers]) => {
                      const ds = deptState(deptUsers);
                      return (
                        <div key={dept}>
                          {/* Department header */}
                          <div
                            onClick={() => toggleDepartment(deptUsers)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: ".6rem",
                              padding: ".4rem .75rem .4rem 1rem",
                              background: "#f8fafc",
                              borderTop: "1px solid #f1f5f9",
                              borderBottom: "1px solid #f1f5f9",
                              cursor: "pointer",
                              position: "sticky",
                              top: 0,
                              zIndex: 1,
                            }}>
                            <Checkbox
                              checked={ds === "all"}
                              indeterminate={ds === "partial"}
                              onChange={() => toggleDepartment(deptUsers)}
                            />
                            <span
                              style={{
                                fontSize: ".72rem",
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
                                fontSize: ".72rem",
                                color: "#94a3b8",
                                background: "#e2e8f0",
                                borderRadius: 10,
                                padding: ".1rem .45rem",
                                fontWeight: 600,
                              }}>
                              {ds === "all"
                                ? `${deptUsers.length}/${deptUsers.length}`
                                : ds === "partial"
                                  ? `${deptUsers.filter((u) => selectedSet.has(u.id)).length}/${deptUsers.length}`
                                  : deptUsers.length}
                            </span>
                          </div>

                          {/* Users in department */}
                          {deptUsers.map((u) => {
                            const checked = selectedSet.has(u.id);
                            return (
                              <div
                                key={u.id}
                                onClick={() => toggle(u.id)}
                                style={rowStyle(checked)}
                                onMouseEnter={(e) => {
                                  if (!checked)
                                    e.currentTarget.style.background =
                                      "#f8fafc";
                                }}
                                onMouseLeave={(e) => {
                                  if (!checked)
                                    e.currentTarget.style.background =
                                      "transparent";
                                }}>
                                <Checkbox
                                  checked={checked}
                                  onChange={() => toggle(u.id)}
                                />

                                <div
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: "50%",
                                    flexShrink: 0,
                                    background: checked ? "#2563eb" : "#e2e8f0",
                                    color: checked ? "#fff" : "#64748b",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: ".8rem",
                                    fontWeight: 700,
                                  }}>
                                  {u.name.charAt(0).toUpperCase()}
                                </div>

                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div
                                    style={{
                                      fontWeight: 600,
                                      fontSize: ".88rem",
                                      color: "#1e293b",
                                    }}>
                                    {u.name}
                                    <span
                                      style={{
                                        fontWeight: 400,
                                        color: "#64748b",
                                        marginLeft: ".35rem",
                                      }}>
                                      @{u.username}
                                    </span>
                                  </div>
                                  {u.designation && (
                                    <div
                                      style={{
                                        fontSize: ".77rem",
                                        color: "#94a3b8",
                                        marginTop: ".1rem",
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

            {selectedIds.length > 0 && (
              <span
                style={{
                  fontSize: ".75rem",
                  color: "#64748b",
                  marginTop: ".3rem",
                  display: "block",
                }}>
                {selectedIds.length === allUsers.length
                  ? `All ${allUsers.length} staff members selected`
                  : `${selectedIds.length} recipient${selectedIds.length > 1 ? "s" : ""} selected`}
              </span>
            )}
          </div>

          {/* ── Reference ── */}
          <div className="form-group">
            <label>Reference</label>
            <input
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              placeholder="e.g. LG/HR/VOL.1/001"
            />
          </div>

          {/* ── Subject ── */}
          <div className="form-group">
            <label>
              Subject <span style={{ color: "#dc2626" }}>*</span>
            </label>
            <input
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              required
              placeholder="Memo subject"
            />
          </div>

          {/* ── Body ── */}
          <div className="form-group">
            <label>
              Body <span style={{ color: "#dc2626" }}>*</span>
            </label>
            <textarea
              rows={12}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              required
              placeholder="Write your memo here…"
            />
          </div>

          {/* ── Attachments ── */}
          <div className="form-group">
            <label>
              Attachments{" "}
              <span style={{ fontWeight: 400, color: "#94a3b8" }}>
                (optional, max {MAX_FILE_MB} MB each)
              </span>
            </label>
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current.click()}
              style={{
                border: "2px dashed #cbd5e1",
                borderRadius: "8px",
                padding: "1.2rem",
                textAlign: "center",
                cursor: "pointer",
                color: "#94a3b8",
                fontSize: ".88rem",
                transition: "border-color .15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.borderColor = "#3b82f6")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.borderColor = "#cbd5e1")
              }>
              📎 Click or drag &amp; drop files here
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              style={{ display: "none" }}
              onChange={(e) => addFiles(Array.from(e.target.files))}
            />
            {fileError && <p className="error-msg">{fileError}</p>}
            {files.length > 0 && (
              <div
                style={{
                  marginTop: ".5rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: ".35rem",
                }}>
                {files.map((f, i) => (
                  <div
                    key={i}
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
                      {fileIcon(f.type)}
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
                      {f.name}
                    </span>
                    <span
                      style={{
                        fontSize: ".75rem",
                        color: "#94a3b8",
                        flexShrink: 0,
                      }}>
                      {formatBytes(f.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "#ef4444",
                        fontSize: "1rem",
                        lineHeight: 1,
                        padding: 0,
                      }}>
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && <p className="error-msg">{error}</p>}

          <div style={{ display: "flex", gap: ".6rem", marginTop: ".5rem" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}>
              {loading
                ? "Sending…"
                : `📤 Send Memo${files.length ? ` · ${files.length} file${files.length > 1 ? "s" : ""}` : ""}`}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigate(-1)}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
