/** @file Application routes for the DBWorkshop trade workspace. */
import { Navigate, Route, Routes } from 'react-router';
import AuthProvider from '@/auth/AuthProvider.jsx';
import RequireAuth from '@/auth/RequireAuth.jsx';
import AccountPage from '@/pages/AccountPage/AccountPage.jsx';
import WorkspacePage from '@/pages/WorkspacePage/WorkspacePage.jsx';

export default function App() {
  return <AuthProvider><Routes>
    <Route path="/" element={<Navigate to="/sign-in" replace />} />
    <Route path="/sign-in" element={<AccountPage />} />
    <Route path="/sign-up" element={<Navigate to="/sign-in" replace />} />
    <Route element={<RequireAuth />}><Route path="/workspace" element={<WorkspacePage />} /></Route>
    <Route path="*" element={<Navigate to="/sign-in" replace />} />
  </Routes></AuthProvider>;
}
