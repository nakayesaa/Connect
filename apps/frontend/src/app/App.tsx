import LandingPage from '../features/landing/LandingPage';
import LoginPage from '../features/auth/LoginPage';

export function App() {
  if (window.location.pathname.replace(/\/$/, '') === '/login') {
    return <LoginPage />;
  }
  return <LandingPage />;
}
