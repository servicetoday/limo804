import Link from 'next/link';
import { MapPin, Phone } from 'lucide-react';
import Logo from '../components/Logo';
import ManageBookingLink from '../components/ManageBookingLink';
import styles from '../components/ServicePage.module.css';

export const metadata = {
  title: 'Private Interstate Transfers from Sydney | LIMO804',
  description: 'Request a private interstate chauffeur transfer from Sydney to Melbourne, Brisbane, the Gold Coast, Adelaide, Canberra or another destination.',
};

const routes = [
  {
    title: 'Sydney to Melbourne',
    description: 'Travel from Sydney to your home, hotel or office in Melbourne. Share your preferred pick-up time and any stops you’d like to make along the Hume Highway so we can plan the journey with you.',
  },
  {
    title: 'Sydney to Queensland',
    description: 'Arrange a private transfer to Brisbane, the Gold Coast or another Queensland destination. Give us your final address and tell us if you’d like to stop for a meal or a break on the way.',
  },
  {
    title: 'Sydney to Adelaide',
    description: 'Plan a long-distance transfer to Adelaide for a relocation, an extended stay or a visit with family. Let us know how much luggage you’ll bring and whether you’d like to discuss an overnight stop.',
  },
  {
    title: 'Sydney to Canberra',
    description: 'Book a door-to-door journey to Canberra for a meeting, an event or a private visit. Share your arrival time and whether you’d like a return transfer to Sydney.',
  },
];

export default function InterstateTransferPage() {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <ManageBookingLink />
      <div className={`header-inner ${styles.header}`}>
        <Logo />
        <nav aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/fleet">Our Fleet</Link>
          <Link href="/airport-transfers">Airport Transfers</Link>
          <Link href="/corporate">Corporate</Link>
          <Link href="/weddings">Weddings</Link>
          <Link href="/tours">Tours</Link>
          <Link href="/interstate-transfer" aria-current="page">Interstate Transfer</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <Link className="gold-button" href="/quote">Get a quote</Link>
      </div>
    </header>

    <main id="main" className={styles.main}>
      <section className={`hero landing-hero ${styles.hero}`} aria-labelledby="interstate-heading">
        <div className="hero-photo" />
        <div className="hero-shade" />
        <div className="hero-inner"><div className="hero-copy">
          <h1 id="interstate-heading">Interstate transfers<br />from Sydney.</h1>
          <p className="hero-description">Travel door to door with a private chauffeur. Plan your pick-up, drop-off and stops around your schedule.</p>
          <div className="hero-actions flex-wrap">
            <Link className="gold-button ride-button" href="/quote">Get a transfer quote</Link>
            <a className="fleet-link" href="#interstate-routes">Explore routes</a>
          </div>
        </div></div>
      </section>

      <section id="interstate-routes" className={`section-shell ${styles.occasions}`} aria-labelledby="routes-heading">
        <h2 id="routes-heading">Interstate routes from Sydney</h2>
        <div className={styles.cards}>
          {routes.map(({ title, description }) => <article key={title}>
            <MapPin size={27} strokeWidth={1.4} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
          </article>)}
        </div>
      </section>

      <section className="contact-section" aria-labelledby="transfer-quote-heading">
        <div>
          <h2 id="transfer-quote-heading">Request an interstate quote</h2>
          <p>Include your pick-up and drop-off addresses, travel date, passenger count, luggage and any planned stops. If you have another destination in mind, share the address and we’ll confirm availability and pricing.</p>
          <p>
            <a href="tel:0416934865"><Phone className="inline-block" size={18} aria-hidden="true" /> 0416 934 865</a><br />
            <a href="tel:0424135786"><Phone className="inline-block" size={18} aria-hidden="true" /> 0424 135 786</a>
          </p>
        </div>
        <Link className="gold-button" href="/quote">Get a transfer quote</Link>
      </section>
    </main>

    <footer className="footer"><Logo /><p>Chauffeur &amp; limousine services · Sydney, Australia</p><span>© {new Date().getFullYear()} LIMO804. All rights reserved.</span></footer>
  </>;
}
