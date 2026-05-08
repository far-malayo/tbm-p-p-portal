import { useState } from 'react';
import { login } from '../api/auth';
import { useNavigate } from 'react-router-dom';
import '../design/AdminLogin.css';
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim() || !password.trim()) {
      toast.warning('Please enter username and password');
      return;
    }

    setLoading(true);
    try {
      await login({ username, password });
      navigate('/repository');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      <div className="login-container">
        <div className="login-card">
          {/* Logo/Header */}
          <div className="login-logo">
            <div className="logo-circle">
              <span className="logo-text">B</span>
            </div>
          </div>

          {/* Title */}
          <h1 className="login-title">TBM POLICIES AND PROCEDURES</h1>

          {/* Sign In Label */}
          <p className="login-label">SIGN IN</p>

          {/* Form */}
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Username</label>
              <input
                type="text"
                className="form-input"
                value={username}
                onChange={e => setUsername(e.target.value)}
                disabled={loading}
                placeholder=""
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={loading}
                placeholder=""
                autoComplete="current-password"
                onKeyDown={e => e.key === 'Enter' && handleSubmit(e as any)}
              />
            </div>

            <a href="#" className="forgot-password" onClick={(e) => {
              e.preventDefault();
              toast.info('Password reset functionality coming soon');
            }}>
              Forgot Password?
            </a>

            <button className="sign-in-btn" type="submit" disabled={loading}>
              {loading ? 'Signing in…' : 'SIGN IN'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}