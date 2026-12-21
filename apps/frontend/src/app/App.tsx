import LandingPage from '../features/landing/LandingPage';
import LoginPage from '../features/auth/LoginPage';
import { useEffect } from 'react';
import PlanListPage from '../features/plans/PlanListPage';
import PlanDetailPage from '../features/plans/PlanDetailPage';
import PlanEditorPage from '../features/plans/PlanEditorPage';

// Selects the React page from the current browser URL.
export function App() {
  const path = window.location.pathname.replace(/\/$/, '');
  useEffect(() => {
    if (path === '/account') window.location.replace('/plans');
  }, [path]);
  if (path === '/account') return null;
  // Login and registration share the same form component with different modes.
  if (path === '/login') return <LoginPage />;
  if (path === '/register') return <LoginPage registering />;
  if (path === '/plans') return <PlanListPage />;
  if (path === '/my-commitments') return <PlanListPage scope="committed" />;
  if (path === '/my-plans') return <PlanListPage scope="mine" />;
  if (path === '/plans/new') return <PlanEditorPage />;
  const edit = path.match(/^\/plans\/([0-9a-f-]+)\/edit$/i);
  if (edit) return <PlanEditorPage id={edit[1]} />;
  const detail = path.match(/^\/plans\/([0-9a-f-]+)$/i);
  if (detail) return <PlanDetailPage id={detail[1]} />;
  return <LandingPage />;
}
