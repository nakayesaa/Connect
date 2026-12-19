import type { ReactNode } from 'react';
import padelPoster from '../../assets/landing/hero/padel.webp';
import './workflow.css';

const participants = [
  { name: 'Nadia Putri', avatar: 'nadia.webp', time: 'Just now' },
  { name: 'Arif Pratama', avatar: 'arif.webp', time: '2 min ago' },
  { name: 'Dina Rahma', avatar: 'dina.webp', time: '5 min ago' },
];

function PhonePreview({ children, className }: { children: ReactNode; className: string }) {
  return (
    <div className={`workflow-phone ${className}`}>
      <div className="workflow-phone-screen">
        <div className="workflow-phone-status" aria-hidden="true">
          <span>9:41</span><i className="workflow-phone-island" />
          <span className="workflow-phone-indicators"><i /><i /></span>
        </div>
        <div className="workflow-phone-content">{children}</div>
        <div className="workflow-phone-home" aria-hidden="true" />
      </div>
    </div>
  );
}

export default function HowItWorks() {
  return (
    <section className="connect-workflow" id="how-it-works" aria-labelledby="workflow-title">
      <div className="workflow-heading">
        <h2 id="workflow-title">From maybe to happening.</h2>
        <p>Everything you need to turn a plan into reality.</p>
      </div>
      <div className="workflow-grid">
        <article>
          <div className="workflow-scene workflow-scene-create">
            <div className="workflow-poster-frame"><img src={padelPoster} alt="Original Padel Club plan poster" /></div>
            <div className="workflow-plan-draft">
              <h4>Friday night padel</h4>
              <div className="workflow-draft-info">
                <div><span>Minimum people</span><strong>8 players</strong></div>
                <div><span>Per person</span><strong>Rp 75.000</strong></div>
              </div>
            </div>
          </div>
          <h3>Make a plan</h3>
          <p>Pick what to do, set a target and share the link.</p>
        </article>
        <article>
          <div className="workflow-scene workflow-scene-interest">
            <PhonePreview className="workflow-activity">
              <header className="workflow-activity-header">
                <h4>Participants</h4>
                <p>Friday night padel</p>
              </header>
              <div className="workflow-interest-summary">
                <div className="workflow-progress-label"><b>8<span> / 8</span></b><p>Interested</p></div>
                <div className="workflow-progress"><span /></div>
                <p>Payment is now open.</p>
              </div>
              <h5 className="workflow-list-heading">Interested</h5>
              <ul className="workflow-participants">
                {participants.map((participant) => (
                  <li key={participant.name}>
                    <img src={`/images/landing/workflow/${participant.avatar}`} alt="" />
                    <b>{participant.name}</b>
                    <span className="workflow-participant-status">{participant.time}</span>
                  </li>
                ))}
              </ul>
            </PhonePreview>
          </div>
          <h3>Get everyone in</h3>
          <p>Collect interest first and unlock payment when the target is met.</p>
        </article>
        <article>
          <div className="workflow-scene workflow-scene-paid">
            <PhonePreview className="workflow-payment">
              <div className="workflow-ticket">
                <div className="workflow-ticket-cover">
                  <img src={padelPoster} alt="" />
                  <div><span>Plan confirmed</span><h4>Friday night<br />padel.</h4></div>
                </div>
                <div className="workflow-ticket-details">
                  <div><span>When</span><strong>Friday, 7 PM</strong></div>
                  <div><span>Where</span><strong>Surabaya</strong></div>
                </div>
              </div>
              <div className="workflow-receipt">
                <h4>Payments received</h4>
                <div className="workflow-receipt-amount">Rp 600.000</div>
                <dl className="workflow-payment-details">
                  <div><dt>Participants paid</dt><dd>8 of 8</dd></div>
                  <div><dt>Price per person</dt><dd>Rp 75.000</dd></div>
                </dl>
                <p className="workflow-receipt-message">Everyone's in. See you on court.</p>
              </div>
            </PhonePreview>
          </div>
          <h3>Make it happen</h3>
          <p>Everyone pays their share and the plan is confirmed.</p>
        </article>
      </div>
      <a className="workflow-action" href="#plans">Explore plan ideas</a>
    </section>
  );
}
