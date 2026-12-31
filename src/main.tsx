import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { replaceLegacyAddress } from './navigation';
import './index.css';

replaceLegacyAddress();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
