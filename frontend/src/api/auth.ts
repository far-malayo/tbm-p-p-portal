import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${API_BASE}/api`;

export interface AuthData {
  username: string;
  password: string;
}

export const login = (data: AuthData) =>
  axios.post(`${API}/auth/login`, data, { withCredentials: true });

export const logout = () =>
  axios.post(`${API}/auth/logout`, {}, { withCredentials: true });

// Lightweight auth check — hits a protected endpoint to verify the cookie is valid
export const checkAuth = () =>
  axios.get(`${API}/requests/requests/filter-options`, { withCredentials: true });