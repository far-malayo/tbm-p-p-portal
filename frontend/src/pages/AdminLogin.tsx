import { useState } from 'react';
import { login } from '../api/auth';
import { useNavigate, Link } from 'react-router-dom';
import '../design/Global.css';
import '../design/AdminLogin.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { ToastContainer, toast } from "react-toastify";
import 'react-toastify/dist/ReactToastify.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPw, setShowPw]     = useState(false);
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
    <div className="al-page">
      <Header />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={true}
        toastStyle={{ fontFamily: 'Josefin Sans, sans-serif' }}
      />

      {loading && (
        <div className="fullscreen-loader">
          <div className="loader-animation">
            <div></div><div></div><div></div><div></div>
          </div>
          <p>Logging in...</p>
        </div>
      )}

      <div className="al-container">
        <div className="al-card">

          {/* Heading */}
          <p className="al-eyebrow">The Bellevue Manila</p>
          <h2 className="al-title">Access Authorization Form</h2>
          <p className="al-subtitle">Admin Portal</p>
          <span className="al-rule" />

          {/* Form */}
          <form className="al-form" onSubmit={handleSubmit}>
            <div className="al-field">
              <label>Username</label>
              <input
                value={username}
                onChange={e => setUsername(e.target.value)}
                disabled={loading}
                placeholder="Enter your username"
                autoComplete="username"
              />
            </div>

            <div className="al-field">
              <label>Password</label>
              <div className="al-pw-wrap">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  onKeyDown={e => e.key === 'Enter' && handleSubmit(e as any)}
                />
                <button
                  type="button"
                  className="al-pw-toggle"
                  onClick={() => setShowPw(p => !p)}
                  tabIndex={-1}
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button className="al-submit" type="submit" disabled={loading}>
              {loading ? 'Logging in…' : 'Login'}
            </button>
          </form>

          {/* Divider + Go to Form */}
          <div className="al-divider">
            <span />
            <p>Not an admin?</p>
            <span />
          </div>

          <Link to="/form" className="al-form-link">
            Go to Access Request Form
          </Link>

        </div>
      </div>

      <Footer />
    </div>
  );
}