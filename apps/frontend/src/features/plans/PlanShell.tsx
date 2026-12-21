import { useEffect, useState, type ReactNode } from 'react';
import { authApi, type User } from '../auth/auth-api';
import navigationIcons from '../../assets/navigation/connect-icons.png';
import './plans-app.css';

const navigation = [
  { id: 'explore', label: 'Explore', href: '/plans' },
  { id: 'mine', label: 'My plans', href: '/my-plans' },
  { id: 'committed', label: 'Commitments', href: '/my-commitments' },
  { id: 'create', label: 'Create a plan', href: '/plans/new' },
] as const;

// Displays the authenticated user and provides logout in the workspace navigation.
export function PlanShell({ children, active = 'explore' }: { children: ReactNode; active?: 'explore' | 'mine' | 'committed' | 'create' }) {
  const [user, setUser] = useState<User | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutMessage, setLogoutMessage] = useState('');
  // Loads the current user from the authenticated backend session when the page mounts.
  useEffect(() => {
    let mounted = true;
    authApi.session().then(session => { if (mounted) setUser(session); });
    return () => { mounted = false; };
  }, []);
  // Requests session revocation and returns the browser to public plan discovery.
  async function logout() {
    setLoggingOut(true);
    setLogoutMessage('');
    try {
      await authApi.logout();
      window.location.assign('/plans');
    } catch (error) {
      setLogoutMessage(error instanceof Error ? error.message : 'Unable to log out.');
      setLoggingOut(false);
    }
  }

  const login = '/login?next=' + encodeURIComponent(window.location.pathname);
  return (
    <div className="plan-app">
      <header className="plan-topbar">
        <a className="plan-wordmark" href="/" aria-label="Connect home">connect<span>.</span></a>
        <nav className="plan-topbar-nav" aria-label="Application">
          {navigation.map(item => (
            <a key={item.id} className="plan-nav-link" href={item.href} aria-label={item.label} aria-current={active === item.id ? 'page' : undefined}>
              <span className={`plan-nav-icon plan-nav-icon--${item.id}`} aria-hidden="true">
                <img src={navigationIcons} alt="" />
              </span>
              <span className="plan-nav-label">{item.id === 'create' ? 'Create plan' : item.label}</span>
            </a>
          ))}
        </nav>
        <div className="plan-topbar-profile">
          {user ? (
            <>
              <div className="plan-topbar-account" title={user.name}>
                <span className="plan-account-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
                <span className="plan-account-name">{user.name}</span>
              </div>
              <button className="plan-topbar-logout" onClick={logout} disabled={loggingOut}>{loggingOut ? 'Logging out…' : 'Log out'}</button>
            </>
          ) : (
            <a className="plan-account-guest" href={login}>Log in</a>
          )}
          {logoutMessage && <p className="plan-logout-message" role="alert">{logoutMessage}</p>}
        </div>
      </header>
      <main className="plan-main">{children}</main>
    </div>
  );
}
