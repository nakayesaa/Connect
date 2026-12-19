import { useEffect, useState, type ReactNode } from 'react';
import { authApi, type User } from '../auth/auth-api';
import './plans-app.css';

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
        <a className="plan-wordmark" href="/">connect<span>.</span></a>
        <nav aria-label="Application">
          <a href="/plans" aria-current={active === 'explore' ? 'page' : undefined}>Explore</a>
          <a href="/my-plans" aria-current={active === 'mine' ? 'page' : undefined}>My plans</a>
          <a href="/my-commitments" aria-current={active === 'committed' ? 'page' : undefined}>Commitments</a>
          <a href="/plans/new" aria-current={active === 'create' ? 'page' : undefined}>Create a plan</a>
        </nav>
        <a className="plan-sidebar-account" href={user ? '/account' : login}>{user ? user.name : 'Log in'}</a>
      </aside>
      <main className="plan-main">{children}</main>
    </div>
  );
}
