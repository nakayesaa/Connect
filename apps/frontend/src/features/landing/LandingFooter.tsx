import padel from '../../assets/landing/hero/padel.webp';
import pottery from '../../assets/landing/hero/pottery.webp';
import hike from '../../assets/landing/hero/hike.webp';
import matcha from '../../assets/landing/hero/matcha.webp';
import './footer.css';

const previews = [
  { title: 'Pottery day', detail: '6 of 8 interested', image: pottery },
  { title: 'Sunday hike', detail: '12 people going', image: hike },
  { title: 'Matcha social', detail: '4 of 6 interested', image: matcha },
];

export default function LandingFooter() {
  return (
    <footer className="connect-footer">
      <div className="footer-scene" aria-hidden="true">
        <div className="footer-orbit footer-orbit-one" />
        <div className="footer-orbit footer-orbit-two" />
        <div className="footer-phone">
          <div className="footer-phone-screen">
            <div className="footer-phone-status"><span>9:41</span><i /><span>▮▮▮</span></div>
            <div className="footer-phone-body">
              <div className="footer-phone-brand">connect.</div>
              <h3>Make time<br />for good things.</h3>
              <div className="footer-phone-plan">
                <img src={padel} alt="" />
                <div className="footer-phone-plan-body">
                  <span>Friday · Surabaya</span>
                  <h4>Friday night padel</h4>
                  <div className="footer-phone-progress"><span /></div>
                  <div className="footer-phone-meta"><span>6 of 8 interested</span><strong>Rp 75.000</strong></div>
                  <div className="footer-phone-button">I'm interested</div>
                </div>
              </div>
            </div>
          </div>
        </div>
        {previews.map((preview, index) => (
          <div className={`footer-preview footer-preview-${index + 1}`} key={preview.title}>
            <img src={preview.image} alt="" />
            <div><strong>{preview.title}</strong><span>{preview.detail}</span></div>
          </div>
        ))}
      </div>
      <div className="footer-message">
        <h2>Good plans.<br /><span>Better together.</span></h2>
        <a className="footer-cta" href="/plans">Find your people <span aria-hidden="true">↗</span></a>
      </div>
      <div className="footer-links">
        <a className="footer-brand" href="#top">connect.</a>
        <nav aria-label="Footer navigation">
          <a href="#how-it-works">How it works</a>
          <a href="/plans">Explore plans</a>
          <a href="/plans/new">Start a plan</a>
        </nav>
      </div>
    </footer>
  );
}
