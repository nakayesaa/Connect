import LandingPage from '../features/landing/LandingPage';
import LoginPage from '../features/auth/LoginPage';
import AccountPage from '../features/auth/AccountPage';

export function App() {
  const path = window.location.pathname.replace(/\/$/, '');
  if (path === '/login') return <LoginPage />;
  if (path === '/register') return <LoginPage registering />;
  if (path === '/account') return <AccountPage />;
  return <LandingPage />;
}
