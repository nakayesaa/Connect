import { useEffect, useState } from 'react';
import './nav.css';

const links = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Explore plans', href: '#plans' },
];

export default function LandingNav({ signedIn }: { signedIn: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById('home');
    if (!hero) return;

    const observer = new IntersectionObserver(([entry]) => {
      const pastHero = entry.boundingClientRect.bottom <= 0;
      setVisible(pastHero);
      if (!pastHero) setMenuOpen(false);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  return (
    <header className="connect-nav">
      <a className="connect-brand" href="#top" aria-label="Connect home">
        <span className="connect-brand-mark" aria-hidden="true"><i /><i /></span>
        connect<span className="connect-brand-dot">.</span>
      </a>
      <button
        type="button"
        className="connect-menu-toggle"
        aria-expanded={menuOpen}
        aria-controls="connect-nav-links"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? 'Close' : 'Menu'}
        <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
      </button>
      <nav id="connect-nav-links" className={`connect-nav-links ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
        {[...links, { label: signedIn ? "Account" : "Log in", href: signedIn ? "/account" : "/login" }].map((link) => (
          <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>{link.label}</a>
        ))}
      </nav>
      <a className="connect-nav-action" href="#how-it-works">Start a plan</a>
    </header>
  );
}
