import Link from 'next/link';
import { CalendarClock, CarFront, Grape, MapPin, Mountain, Phone, Trees, UserRound, Waves } from 'lucide-react';
import Logo from '../components/Logo';
import ManageBookingLink from '../components/ManageBookingLink';
import styles from '../components/ServicePage.module.css';

export const metadata = {
  title: 'Private Day Tours from Sydney | LIMO804',
  description: 'Plan a private chauffeur day tour from Sydney to the Blue Mountains, Hunter Valley, Royal National Park and the South Coast, Port Stephens or the Southern Highlands.',
};

const tours = [
  {
    icon: Mountain,
    title: 'Blue Mountains',
    description: 'See the Three Sisters from Echo Point and look out over the forested Jamison Valley. Spend time among the cafés and shops in Leura, or add a stop at Wentworth Falls or a ride at Scenic World.',
    guide: 'https://www.visitnsw.com/articles/blue-mountains-scenic-day-trip',
  },
  {
    icon: Grape,
    title: 'Hunter Valley',
    description: 'Spend the day among the vineyards of Pokolbin and Lovedale. Build your itinerary around a tasting of the region’s signature semillon, a visit to a boutique cellar door and a leisurely vineyard lunch.',
    guide: 'https://www.visitnsw.com/articles/sip-through-hunter-valleys-best-wineries-and-cellar-doors',
  },
  {
    icon: Trees,
    title: 'Royal National Park & South Coast',
    description: 'Wind through Royal National Park on the Grand Pacific Drive, then follow the coastline across Sea Cliff Bridge. Allow time for ocean views and a lunch stop by the water on the South Coast.',
    guide: 'https://www.visitnsw.com/destinations/south-coast/wollongong-and-surrounds/stanwell-park/attractions/sea-cliff-bridge',
  },
  {
    icon: Waves,
    title: 'Port Stephens',
    description: 'Explore Nelson Bay’s waterfront, take in the headland views near Shoal Bay or head to Anna Bay for the sweeping Stockton sand dunes. A dolphin-watching cruise is an option if you’d like to spend part of the day on the water.',
    guide: 'https://www.visitnsw.com/destinations/north-coast/port-stephens-area/nelson-bay',
  },
  {
    icon: MapPin,
    title: 'Southern Highlands',
    description: 'Browse Bowral’s antique shops and boutiques, stop for lunch in historic Berrima and take in the view from the Fitzroy Falls lookout. If you prefer a slower afternoon, make time for a cool-climate cellar door.',
    guide: 'https://www.visitnsw.com/articles/day-trip-to-the-southern-highlands-from-sydney',
  },
];

const benefits = [
  { icon: UserRound, text: 'Private Chauffeur' },
  { icon: CarFront, text: 'Luxury Fleet' },
  { icon: CalendarClock, text: 'Same-Day Return' },
  { icon: MapPin, text: 'Flexible Stops' },
];

export default function ToursPage() {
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
          <Link href="/tours" aria-current="page">Tours</Link>
          <Link href="/interstate-transfer">Interstate Transfer</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <Link className="gold-button" href="/quote">Get a quote</Link>
      </div>
    </header>

    <main id="main" className={styles.main}>
      <section className={`hero landing-hero ${styles.hero}`} aria-labelledby="tours-heading">
        <div className={`hero-photo ${styles.photo}`} style={{ backgroundImage: "url('/images/blue-mountains.jpg')" }} />
        <div className={`hero-shade ${styles.shade}`} />
        <div className="hero-inner"><div className="hero-copy">
          <h1 id="tours-heading">Private day tours<br />from Sydney.</h1>
          <p className="hero-description">Explore mountain villages, wine country and the NSW coast with your own chauffeur for the day.</p>
          <div className="hero-actions flex-wrap">
            <Link className="gold-button ride-button" href="/quote">Get a tour quote</Link>
            <a className="fleet-link" href="#destinations">Explore the tours</a>
          </div>
        </div></div>
      </section>

      <section className="benefits" aria-label="Your day tour"><div className="benefits-inner">
        {benefits.map(({ icon: Icon, text }) => <div className="benefit" key={text}><Icon strokeWidth={1.35} aria-hidden="true" /><span>{text}</span></div>)}
      </div></section>

      <section id="destinations" className={`section-shell ${styles.occasions}`} aria-labelledby="destinations-heading">
        <h2 id="destinations-heading">Choose your day trip.</h2>
        <p className={styles.lead}>Start and finish in Sydney. Pick a destination and use these highlights to plan the stops you’d like to make along the way.</p>
        <div className={styles.cards}>
          {tours.map(({ icon: Icon, title, description, guide }) => <article key={title}>
            <Icon size={27} strokeWidth={1.4} aria-hidden="true" />
            <h3>{title}</h3>
            <p>{description}</p>
            <a href={guide} aria-label={`Visit NSW guide to ${title}`}>Visit NSW guide</a>
          </article>)}
        </div>
        <p className={styles.note}>
          Hero photo by <a className="underline" href="https://commons.wikimedia.org/wiki/File:Three_Sisters_from_Jamison_Valley,_Blue_Mountains,_New_South_Wales_(483603)_(9443315130).jpg">Robert Linsdell</a> (<a className="underline" href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>), resized and cropped for display.
        </p>
      </section>

      <section className="contact-section" aria-labelledby="tour-quote-heading">
        <div>
          <h2 id="tour-quote-heading">Plan your day with LIMO804.</h2>
          <p>Choose “By the hour” when requesting a quote. Add your Sydney pick-up address and passenger count, then list your preferred tour stops in the chauffeur note. Ask us about any tastings, cruises or attraction tickets you’d like to arrange.</p>
          <p><a href="tel:0416934865"><Phone className="inline-block" size={18} aria-hidden="true" /> 0416 934 865</a></p>
        </div>
        <Link className="gold-button" href="/quote">Get a tour quote</Link>
      </section>
    </main>

    <footer className="footer"><Logo /><p>Chauffeur &amp; limousine services · Sydney, Australia</p><span>© {new Date().getFullYear()} LIMO804. All rights reserved.</span></footer>
  </>;
}
