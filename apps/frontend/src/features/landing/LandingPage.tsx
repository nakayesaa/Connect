import LandingNav from './LandingNav';
import Hero from './Hero';
import Intro from './Intro';
import HowItWorks from './HowItWorks';
import PlanShowcase from './PlanShowcase';

export default function LandingPage() {
  return (
    <div id="top" className="connect-landing">
      <LandingNav />
      <main>
        <Hero />
        <Intro />
        <HowItWorks />
        <PlanShowcase />
      </main>
    </div>
  );
}
