import { useEffect, useState } from 'react';
import { useSectionVisibility } from './useSectionVisibility';
import './intro.css';

const ideas = [
  { label: 'Sports clubs', description: 'Book a court when you have a full team.', art: 'sports' },
  { label: 'Campus life', description: 'Get your classmates together for a shared order or activity.', art: 'campus' },
  { label: 'Group experiences', description: 'Turn a group chat idea into a plan everyone can commit to.', art: 'group' },
  { label: 'Creative workshops', description: 'Fill the seats before booking your next workshop.', art: 'workshops' },
  { label: 'Weekend trips', description: 'Find enough friends to make the trip happen.', art: 'trips' },
];

export default function Intro() {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState(2);
  const [paused, setPaused] = useState(false);
  const { ref, visible } = useSectionVisibility<HTMLDivElement>();
  const matches = ideas.filter((idea) => idea.label.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!visible || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setSelectedIdea((index) => (index + 1) % ideas.length), 3600);
    return () => window.clearInterval(timer);
  }, [visible, paused]);

  return (
    <section className="connect-intro" aria-label="Discover shared plans">
      <div className="connect-search-area">
        <form
          className="connect-search"
          onSubmit={(event) => {
            event.preventDefault();
            document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth' });
            setSearchOpen(false);
          }}
        >
          <span className="connect-search-icon" aria-hidden="true" />
          <input
            aria-label="Search plan ideas"
            placeholder="Discover plans in Surabaya"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
            onKeyDown={(event) => { if (event.key === 'Escape') setSearchOpen(false); }}
            onBlur={(event) => { if (!event.currentTarget.form?.contains(event.relatedTarget)) setSearchOpen(false); }}
          />
          {searchOpen && (
            <div className="connect-search-results">
              <p>Plan ideas</p>
              {matches.length ? matches.map((idea) => (
                <button key={idea.label} type="submit" onClick={() => setQuery(idea.label)}>{idea.label}</button>
              )) : <p>No matching ideas. Explore all plans below.</p>}
            </div>
          )}
        </form>
      </div>
      <div
        ref={ref}
        className={`connect-intro-examples${visible ? ' is-visible' : ''}`}
        aria-label="Shared plan ideas"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
      >
        <div className="connect-intro-ideas">
          {ideas.map((idea, index) => {
            const offset = (index - selectedIdea + ideas.length + 2) % ideas.length - 2;
            return (
              <button
                key={idea.label}
                className="connect-intro-idea"
                type="button"
                aria-pressed={index === selectedIdea}
                data-offset={offset}
                style={{ '--idea-offset': offset } as React.CSSProperties}
                onClick={() => setSelectedIdea(index)}
              >
                <div className={`connect-idea-art connect-idea-art--${idea.art}`} aria-hidden="true">
                  <i /><i /><i /><i />
                </div>
                <div className="connect-intro-idea-copy">
                  <span>{idea.label}</span>
                  {index === selectedIdea && <p>{idea.description}</p>}
                </div>
              </button>
            );
          })}
        </div>
        <div className="connect-intro-pagination" aria-label="Choose an example">
          {ideas.map((idea, index) => (
            <button key={idea.label} type="button" aria-label={idea.label} aria-pressed={index === selectedIdea} onClick={() => setSelectedIdea(index)} />
          ))}
        </div>
      </div>
    </section>
  );
}
