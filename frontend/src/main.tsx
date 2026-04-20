import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './design/Global.css';
import { LoadingProvider } from './contexts/LoadingContext';
import { setupCsrfProtection } from './api/csrf';

setupCsrfProtection();

function AppBootstrap() {
  React.useEffect(() => {
    const bootLoader = document.getElementById('boot-loader');
    if (!bootLoader) return;

    bootLoader.classList.add('boot-loader-hide');
    window.setTimeout(() => bootLoader.remove(), 200);
  }, []);

  return (
    <LoadingProvider>
      <App />
    </LoadingProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppBootstrap />
  </React.StrictMode>
);