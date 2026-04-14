import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Login        from './pages/AdminLogin';
import Form         from './pages/Form';
import Repository   from './pages/Repository';
import ManagerReview from './pages/ManagerReview';
import MISReview    from './pages/AdminReview';
import AdminCreation from './pages/AdminAccounts';
import ManagerEmails from './pages/ManagerEmails';
import DropdownEdit from './pages/DropdownEdit';
import ManualAdminInput from './pages/ManualAdminInput';
import RequestTracker from './pages/RequestTracker';
import RequestDetails from './pages/RequestDetails';
import AuditLogs from './pages/AuditLogs';
import ProtectedRoute from './routes/ProtectedRoute';
import { ThemeProvider } from './contexts/ThemeContext';

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          {/* Public routes */}
          <Route path="/"                    element={<Form />} />
          <Route path="/misadmin"           element={<Login />} />
          <Route path="/form"                element={<Form />} />
          <Route path="/request-status/:token" element={<RequestTracker />} />
          <Route path="/request-details/:token" element={<RequestDetails />} />
          <Route path="/managerReview/:token" element={<ManagerReview />} />
          <Route path="/mis/:token"          element={<MISReview />} />

          {/* Protected admin routes */}
          <Route path="/repository" element={<ProtectedRoute><Repository /></ProtectedRoute>} />
          <Route path="/managers"   element={<ProtectedRoute><ManagerEmails /></ProtectedRoute>} />
          <Route path="/accounts"   element={<ProtectedRoute><AdminCreation /></ProtectedRoute>} />
          <Route path="/dropdowns"  element={<ProtectedRoute><DropdownEdit /></ProtectedRoute>} />
          <Route path="/manual-input" element={<ProtectedRoute><ManualAdminInput /></ProtectedRoute>} />
          <Route path="/audit-logs"  element={<ProtectedRoute><AuditLogs /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}