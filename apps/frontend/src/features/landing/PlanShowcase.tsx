import { useEffect, useRef, useState } from 'react';
import padel from '../../assets/landing/hero/padel.webp';
import hike from '../../assets/landing/hero/hike.webp';
import pottery from '../../assets/landing/hero/pottery.webp';
import matcha from '../../assets/landing/hero/matcha.webp';
import shirts from '../../assets/landing/hero/shirts.webp';
import badminton from '../../assets/landing/hero/badminton.webp';
import './plans.css';

const concepts = [
  { title: 'Badminton night', image: badminton, description: 'Fill the court and split the booking.' },
  { title: 'Supper club', image: '/images/landing/posters/supper.webp', description: 'Bring everyone around the table.' },
  { title: 'Class shirts', image: shirts, description: 'Bring the entire class into one group order.' },
  { title: 'Movie night', image: '/images/landing/posters/movie.webp', description: 'Get the group together for a film.' },
  { title: 'Sunday hike', image: hike, description: 'Get the crew together for a day outdoors.' },
  { title: 'Sunday cycle', image: '/images/landing/posters/cycle.webp', description: 'Get the group together for a ride.' },
  { title: 'Padel club', image: padel, description: 'Find enough players to get the match going.' },
  { title: 'Game night', image: '/images/landing/posters/game.webp', description: 'Invite your friends for an evening of games.' },
  { title: 'Pottery day', image: pottery, description: 'Make something together in a group workshop.' },
  { title: 'Photo walk', image: '/images/landing/posters/photo.webp', description: 'Explore the city with fellow photographers.' },
  { title: 'Matcha social', image: matcha, description: 'Gather your friends around a good cup of matcha.' },
  { title: 'Bake together', image: '/images/landing/posters/bake.webp', description: 'Share a baking class with friends.' },
];

const train = [...concepts, ...concepts.slice(0, 5)];

export default function PlanShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const featured = train[selected ?? 6];

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;
    let frame = 0;
    let lastProgress = -1;
    let visible = false;
    const media = window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 750px)');

    const update = () => {
      frame = 0;
      const bounds = section.getBoundingClientRect();
      const progress = media.matches ? 0 : Math.max(0, Math.min(1, (window.innerHeight - bounds.top) / bounds.height));
      if (progress === lastProgress) return;
      lastProgress = progress;
      track.style.setProperty('--scroll-progress', String(progress));
    };
    const scheduleUpdate = () => {
      if (visible && !media.matches && !frame) frame = window.requestAnimationFrame(update);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) scheduleUpdate();
    });
    observer.observe(section);
    const onMediaChange = () => {
      if (media.matches) update();
      else scheduleUpdate();
    };
    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    media.addEventListener('change', onMediaChange);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      media.removeEventListener('change', onMediaChange);
    };
  }, []);

  return (
    <section ref={sectionRef} className="connect-plans" id="plans" aria-labelledby="plans-title">
      <div className="connect-plans-copy">
        <h2 id="plans-title">So many reasons<br />to get together.</h2>
        <p>Little plans, big memories. Bring an idea and find your people.</p>
      </div>
      <div className="connect-plans-gallery" aria-label="Example shared plans">
        <div ref={trackRef} className="connect-plans-track">
          {train.map((concept, index) => (
            <button
              type="button"
              className="connect-plans-card"
              key={`${concept.title}-${index}`}
              aria-label={concept.title}
              aria-pressed={index === selected}
              onClick={() => setSelected(index === selected ? null : index)}
              style={{ '--card-index': index } as React.CSSProperties}
            >
              <img src={concept.image} alt="" loading="lazy" width="512" height="512" />
            </button>
          ))}
        </div>
      </div>
      <div className="connect-plans-detail" aria-live="polite">
        <div>
          <h3>{featured.title}</h3>
          <p>{featured.description}</p>
        </div>
        <a href="#how-it-works">Start planning</a>
      </div>
    </section>
  );
}
