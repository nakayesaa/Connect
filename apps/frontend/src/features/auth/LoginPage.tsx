import { useState, type FormEvent } from 'react';
import './login.css';
import { authApi, type LoginChallenge } from './auth-api';

// Renders registration or login and switches to the OTP form when a challenge is issued.
export default function LoginPage({ registering = false }: { registering?: boolean }) {
  const next = new URLSearchParams(window.location.search).get('next');
  const destination = next && /^\/(?:my-plans|my-commitments|plans(?:\/(?:new|[0-9a-f-]+(?:\/edit)?))?)$/i.test(next) ? next : '/plans';
  const nextQuery = '?next=' + encodeURIComponent(destination);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');

  const [pending, setPending] = useState(false);
  const [challenge, setChallenge] = useState<(LoginChallenge & { email: string }) | null>(null);

  // Reads the submitted form and sends either credentials or an OTP to the backend.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // FormData collects the values of inputs using their name attributes.
    const data = new FormData(event.currentTarget);
    setPending(true);
    setMessage('');
    try {
      if (challenge) {
        // Sends the backend-issued challenge ID together with the code entered by the user.
        await authApi.verify(challenge.challengeId, String(data.get('code')));
        // The backend sets HTTP-only session cookies before the browser opens the workspace.
        window.location.assign(destination);
      } else {
        // Reads the email and password fields from the login form.
        const email = String(data.get('email')).trim();
        const password = String(data.get('password'));
        // Calls the register or login API with the credentials collected from the form.
        const nextChallenge = registering
          ? await authApi.register(String(data.get('name')), email, password)
          : await authApi.login(email, password);
        // Stores the returned challenge ID and expiry so the OTP form becomes visible.
        setChallenge({ ...nextChallenge, email });
      }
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
          <h1 id="login-title">{challenge ? "Check your email" : registering ? "Create an account" : "Log in"}</h1>
          <p>{challenge ? <>Enter the six-digit code sent to <strong>{challenge.email}</strong>. It expires in 5 minutes.</> : registering ? "Make your next plan happen." : "Welcome back. Your next plan awaits."}</p>
        </header>
        <form className="login-form" onSubmit={handleSubmit} key={challenge ? 'verify' : 'credentials'}>
          {challenge ? (
            <div className="login-field">
              <label htmlFor="login-code">Verification code</label>
              <input className="login-code" id="login-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" pattern="[0-9]{6}" maxLength={6} required autoFocus />
            </div>
          ) : <>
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
          </>}
          <button className="login-submit" type="submit" disabled={pending}>{pending ? "Please wait..." : challenge ? "Verify code" : registering ? "Create account" : "Log in"}</button>
          {message && <p className="login-message" role="status">{message}</p>}
        </form>
        {challenge ? <a className="login-guest" href={'/login' + nextQuery}>Request a new code</a> : <p className="login-guest">{registering ? "Already have an account?" : "New to Connect?"} <a href={(registering ? "/login" : "/register") + nextQuery}>{registering ? "Log in" : "Sign up"}</a></p>}
        <a className="login-guest login-guest-link" href="/plans">Continue browsing as a guest</a>
      </section>
    </main>
  );
}
