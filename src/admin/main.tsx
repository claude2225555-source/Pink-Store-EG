import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import AdminApp from './AdminApp';
import '../index.css';

createRoot(document.getElementById('admin-root')!).render(
  <ErrorBoundary title="Pink Store EG Admin">
    <AdminApp />
  </ErrorBoundary>,
);
