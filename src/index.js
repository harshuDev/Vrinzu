// Must run first: captures an auth error from an email link before anything reads the URL.
import './lib/linkError';
// Catches Chrome's one-time "install app" event for the /install page.
import './lib/installPrompt';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import './styles/index.css';
import './styles/landing.css';
import './styles/auth.css';
import './styles/app.css';
import './styles/polish.css';
import './styles/welcome.css';
import './styles/winter.css';
import './styles/stickers.css';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
);

// Register the service worker in production so Vrinzu can be installed as a PWA.
if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/service-worker.js`).catch(() => {});
  });
}
