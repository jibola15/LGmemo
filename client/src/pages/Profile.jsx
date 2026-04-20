import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import ChangePasswordModal from "../components/ChangePasswordModal";

export default function Profile() {
  const { user } = useAuth();
  const [showChange, setShowChange] = useState(false);

  return (
    <div style={{ maxWidth: "560px" }}>
      <div className="page-header">
        <h1>👤 My Profile</h1>
      </div>

      <div className="card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            marginBottom: "1.5rem",
          }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: "50%",
              background: "#2563eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: "1.4rem",
              fontWeight: 700,
              flexShrink: 0,
            }}>
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>
              {user.name}
            </div>
            <div style={{ color: "#64748b", fontSize: ".88rem" }}>
              @{user.username}
            </div>
            {user.designation && (
              <div
                style={{
                  color: "#475569",
                  fontSize: ".83rem",
                  marginTop: ".15rem",
                }}>
                {user.designation}
              </div>
            )}
            <span
              className={`badge badge-${user.role}`}
              style={{ marginTop: ".35rem" }}>
              {user.role}
            </span>
          </div>
        </div>

        <table style={{ marginBottom: "1.2rem" }}>
          <tbody>
            <tr>
              <td style={{ color: "#64748b", paddingLeft: 0, width: "140px" }}>
                Username
              </td>
              <td style={{ fontWeight: 500 }}>@{user.username}</td>
            </tr>
            <tr>
              <td style={{ color: "#64748b", paddingLeft: 0 }}>Designation</td>
              <td style={{ fontWeight: 500 }}>{user.designation || "—"}</td>
            </tr>
            <tr>
              <td style={{ color: "#64748b", paddingLeft: 0 }}>Department</td>
              <td style={{ fontWeight: 500 }}>{user.department || "—"}</td>
            </tr>
            {/*  {user.email && (
              <tr>
                <td style={{ color: '#64748b', paddingLeft: 0 }}>Email</td>
                <td style={{ fontWeight: 500 }}>{user.email}</td>
              </tr>
            )} */}
            <tr>
              <td style={{ color: "#64748b", paddingLeft: 0 }}>Role</td>
              <td style={{ fontWeight: 500, textTransform: "capitalize" }}>
                {user.role}
              </td>
            </tr>
            <tr>
              <td style={{ color: "#64748b", paddingLeft: 0 }}>Member since</td>
              <td style={{ fontWeight: 500 }}>
                {new Date(user.created_at).toLocaleDateString()}
              </td>
            </tr>
          </tbody>
        </table>

        <button className="btn btn-outline" onClick={() => setShowChange(true)}>
          🔐 Change Password
        </button>
      </div>

      {showChange && (
        <ChangePasswordModal onClose={() => setShowChange(false)} />
      )}
    </div>
  );
}
