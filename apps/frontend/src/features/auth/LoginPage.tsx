import { useState, type FormEvent } from 'react';
import './login.css';

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('Login will be available once account services are connected.');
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
          <h1 id="login-title">Log in</h1>
          <p>Welcome back. Your next plan awaits.</p>
        </header>
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" name="email" type="email" placeholder="Enter your email" autoComplete="email" required />
          </div>
          <div className="login-field">
            <label htmlFor="login-password">Password</label>
            <div className="login-password-field">
              <input id="login-password" name="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" autoComplete="current-password" required />
              <button className="login-password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
                  <circle cx="12" cy="12" r="2.5" />
                  {showPassword && <path d="m4 4 16 16" />}
                </svg>
              </button>
            </div>
          </div>
          <button className="login-submit" type="submit">Log in</button>
          {message && <p className="login-message" role="status">{message}</p>}
        </form>
        <a className="login-guest" href="/#plans">Continue browsing as a guest</a>
      </section>
    </main>
  );
}
