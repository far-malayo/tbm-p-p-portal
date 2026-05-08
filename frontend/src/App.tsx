import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/AdminLogin';
import ProtectedRoute from './routes/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Navigate to="/misadmin" replace />} />
        <Route path="/misadmin" element={<Login />} />
        
        {/* Protected Routes */}
        <Route
          path="/repository"
          element={
            <ProtectedRoute>
              <div style={{ padding: '20px' }}>
                <h1>Repository</h1>
                <p>Welcome to the Policies and Procedures Portal</p>
              </div>
            </ProtectedRoute>
          }
        />

        {/* Catch-all for undefined routes */}
        <Route path="*" element={<Navigate to="/misadmin" replace />} />
      </Routes>
    </BrowserRouter>
  );
}