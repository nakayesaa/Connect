import './hero.css';
import atmos from '../../assets/landing/hero/glass-atmosphere.webp';
import padel from '../../assets/landing/hero/padel.webp';
import hiking from '../../assets/landing/hero/hike.webp';
import pottery from '../../assets/landing/hero/pottery.webp';
import matcha from '../../assets/landing/hero/matcha.webp';
import shirts from '../../assets/landing/hero/shirts.webp';
import badminton from '../../assets/landing/hero/badminton.webp';

const posters = [
  { src: padel, name: 'Padel club', position: 'padel' },
  { src: hiking, name: 'Sunday hike', position: 'hiking' },
  { src: pottery, name: 'Pottery day', position: 'pottery' },
  { src: matcha, name: 'Matcha social', position: 'matcha' },
  { src: shirts, name: 'Class merchandise', position: 'shirts' },
  { src: badminton, name: 'Badminton night', position: 'badminton' },
];

export default function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section id="home" className="connect-hero" aria-labelledby="hero-title" style={{ backgroundImage: `url(${atmos})` }}>
      <a className="connect-hero-login" href={signedIn ? "/account" : "/login"}>{signedIn ? "Account" : "Log in"}</a>
      <div className="connect-hero-artwork" aria-hidden="true">
        {posters.map(({ src, name, position }) => (
          <div key={position} className={`connect-hero-poster connect-hero-poster--${position}`}>
            <img src={src} alt={name} width="512" height="512" fetchPriority="high" />
          </div>
        ))}
      </div>
      <div className="connect-hero-content">
        <span className="connect-hero-brand">connect<span>.</span></span>
        <h1 id="hero-title">Good plans.<br />Better<br /><span>together.</span></h1>
        <p>Get your people together, reach your goal, and make the plans you talk about actually happen.</p>
        <a className="connect-hero-primary" href="#how-it-works">Make a plan</a>
        <a className="connect-hero-secondary" href="#plans">Find your next plan</a>
      </div>
    </section>
  );
}
