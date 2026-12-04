import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { BrandIdentityProvider } from './components/brand/BrandIdentityContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <BrandIdentityProvider>
    <App />
  </BrandIdentityProvider>,
);
