import { useEffect, useState } from 'react';
import { authApi, type User } from './auth-api';
import './login.css';

export default function AccountPage() {
  const [user, setUser] = useState<User | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    authApi.session().then((session) => {
      if (!active) return;
      if (!session) window.location.replace('/login');
      else setUser(session);
    });
    return () => { active = false; };
  }, []);

  async function logout() {
    try {
      await authApi.logout();
      window.location.assign('/');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to log out.');
    }
  }

  return (
    <main className="connect-login">
      <a className="login-home" href="/">Back to home</a>
      <section className="login-content">
        <header className="login-heading">
          <h1>{user ? `Hi, ${user.name}` : 'Loading account…'}</h1>
          {user && <p>{user.email}</p>}
        </header>
        {user && <div className="login-form">
          <a className="login-submit" href="/plans">Explore plans</a>
          <a className="login-submit" href="/my-plans">My plans</a>
          <a className="login-submit" href="/my-commitments">My commitments</a>
          <a className="login-submit" href="/plans/new">Create a plan</a>
          <button className="login-submit" type="button" onClick={logout}>Log out</button>
          {message && <p role="status" className="login-message">{message}</p>}
        </div>}
      </section>
    </main>
  );
}
