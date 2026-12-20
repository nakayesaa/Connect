import { useEffect, useState } from 'react';
import { authApi, type User } from '../auth/auth-api';
import LandingNav from './LandingNav';
import Hero from './Hero';
import Intro from './Intro';
import HowItWorks from './HowItWorks';
import PlanShowcase from './PlanShowcase';
import LandingFooter from './LandingFooter';

export default function LandingPage() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let active = true;
    authApi.session().then((session) => {
      if (active) setUser(session);
    });
    return () => { active = false; };
  }, []);

  return (
    <div id="top" className="connect-landing">
      <LandingNav signedIn={Boolean(user)} />
      <main>
        <Hero signedIn={Boolean(user)} />
        <Intro />
        <HowItWorks />
        <PlanShowcase />
      </main>
      <LandingFooter />
    </div>
  );
}
