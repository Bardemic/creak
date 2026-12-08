import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppStoreProvider } from './state/AppStore';
import { ThemeProvider } from './state/ThemeContext';
import './index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element');
}

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <AppStoreProvider>
        <App />
      </AppStoreProvider>
    </ThemeProvider>
  </StrictMode>,
);
