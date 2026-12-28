import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import StorefrontApp from './StorefrontApp';
import '../index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary title="Pink Store EG">
    <StorefrontApp />
  </ErrorBoundary>,
);
