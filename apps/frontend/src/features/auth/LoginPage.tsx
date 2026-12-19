import { useState, type FormEvent } from 'react';
import './login.css';
import { authApi } from './auth-api';

export default function LoginPage({ registering = false }: { registering?: boolean }) {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');

  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage('');
    try {
      const email = String(data.get('email'));
      const password = String(data.get('password'));
      if (registering) await authApi.register(String(data.get('name')), email, password);
      else await authApi.login(email, password);
      window.location.assign('/account');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="connect-login">
      <a className="login-home" href="/" aria-label="Connect home">
        Back to home
      </a>
      <section className="login-content" aria-labelledby="login-title">
        <header className="login-heading">
          <a className="login-brand" href="/" aria-label="Connect home">
            <span className="login-brand-word">connect<span>.</span></span>
          </a>
          <h1 id="login-title">{registering ? "Create an account" : "Log in"}</h1>
          <p>{registering ? "Make your next plan happen." : "Welcome back. Your next plan awaits."}</p>
        </header>
        <form className="login-form" onSubmit={handleSubmit}>
          {registering && <div className="login-field">
            <label htmlFor="login-name">Full name</label>
            <input id="login-name" name="name" autoComplete="name" placeholder="Enter your name" required minLength={2} maxLength={80} />
          </div>}
          <div className="login-field">
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" name="email" type="email" placeholder="Enter your email" autoComplete="email" required />
          </div>
          <div className="login-field">
            <label htmlFor="login-password">Password</label>
            <div className="login-password-field">
              <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autoComplete={registering ? "new-password" : "current-password"} minLength={registering ? 8 : undefined} maxLength={72} required />
              <button className="login-password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                  {showPassword && <path d="m4 4 16 16" />}
                </svg>
              </button>
            </div>
          </div>
          <button className="login-submit" type="submit" disabled={pending}>{pending ? "Please wait..." : registering ? "Create account" : "Log in"}</button>
          {message && <p className="login-message" role="status">{message}</p>}
        </form>
        <p className="login-guest">{registering ? "Already have an account?" : "New to Connect?"} <a href={registering ? "/login" : "/register"}>{registering ? "Log in" : "Sign up"}</a></p>
        <a className="login-guest login-guest-link" href="/#plans">Continue browsing as a guest</a>
      </section>
    </main>
  );
}
