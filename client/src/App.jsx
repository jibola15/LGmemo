import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import ChangePasswordModal from './components/ChangePasswordModal';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import MemoList from './pages/MemoList';
import MemoView from './pages/MemoView';
import Compose from './pages/Compose';
import ComposeNews from './pages/ComposeNews';
import Profile from './pages/Profile';
import UserManagement from './pages/admin/UserManagement';
import AllMemos from './pages/admin/AllMemos';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: '2rem', color: '#94a3b8' }}>Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) return <div style={{ padding: '2rem' }}>Loading…</div>;

  // Force password change gate — blocks ALL navigation until done
  if (user?.must_change_password) {
    return <ChangePasswordModal forced onClose={() => {}} />;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />

      <Route path="/dashboard" element={
        <ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>
      } />

      <Route path="/memos/compose" element={
        <ProtectedRoute><Layout><Compose /></Layout></ProtectedRoute>
      } />
      <Route path="/memos/compose-news" element={
        <ProtectedRoute><Layout><ComposeNews /></Layout></ProtectedRoute>
      } />
      <Route path="/memos/inbox" element={
        <ProtectedRoute><Layout><MemoList /></Layout></ProtectedRoute>
      } />
      <Route path="/memos/sent" element={
        <ProtectedRoute><Layout><MemoList /></Layout></ProtectedRoute>
      } />
      <Route path="/memos/:id" element={
        <ProtectedRoute><Layout><MemoView /></Layout></ProtectedRoute>
      } />

      <Route path="/profile" element={
        <ProtectedRoute><Layout><Profile /></Layout></ProtectedRoute>
      } />

      <Route path="/admin/users" element={
        <ProtectedRoute adminOnly><Layout><UserManagement /></Layout></ProtectedRoute>
      } />
      <Route path="/admin/memos" element={
        <ProtectedRoute adminOnly><Layout><AllMemos /></Layout></ProtectedRoute>
      } />

      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
