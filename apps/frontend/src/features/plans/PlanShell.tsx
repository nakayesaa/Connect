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

export function PlanShell({ children, active = 'explore' }: { children: ReactNode; active?: 'explore' | 'mine' | 'committed' | 'create' }) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    let mounted = true;
    authApi.session().then(session => { if (mounted) setUser(session); });
    return () => { mounted = false; };
  }, []);
  const login = '/login?next=' + encodeURIComponent(window.location.pathname);
  return (
    <div className="plan-app">
      <aside className="plan-sidebar">
        <a className="plan-wordmark" href="/" aria-label="Connect home">connect<span>.</span></a>
        <nav className="plan-sidebar-nav" aria-label="Application">
          {navigation.map(item => (
            <a key={item.id} className="plan-nav-link" href={item.href} aria-label={item.label} aria-current={active === item.id ? 'page' : undefined}>
              <span className={`plan-nav-icon plan-nav-icon--${item.id}`} aria-hidden="true">
                <img src={navigationIcons} alt="" />
              </span>
              <span className="plan-nav-label">{item.id === 'create' ? 'Create plan' : item.label}</span>
            </a>
          ))}
        </nav>
        <a className="plan-sidebar-account" href={user ? '/account' : login} aria-label={user ? `Account: ${user.name}` : 'Log in'}>
          {user ? <span className="plan-account-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span> : <span className="plan-account-guest">Log in</span>}
          {user && <span className="plan-nav-tooltip" aria-hidden="true">{user.name}</span>}
        </a>
      </aside>
      <main className="plan-main">{children}</main>
    </div>
  );
}
