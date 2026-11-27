import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ActionDialogProvider } from './components/ActionDialogProvider';
import './styles.css';
import './interface.css';
import './mobile.css';
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ActionDialogProvider>
      <App />
    </ActionDialogProvider>
  </React.StrictMode>,
);
