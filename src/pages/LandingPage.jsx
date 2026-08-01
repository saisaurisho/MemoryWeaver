import { Link } from "react-router-dom";
import {
  Album,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Image,
  MapPin,
  Network,
  Search,
  Sparkles,
  Upload,
  UserRound,
} from "lucide-react";
import Navbar from "../components/Navbar";
import FeatureCard from "../components/FeatureCard";
import Footer from "../components/Footer";
import heroBackground from "../assets/hero-background.png";
import featuresBackground from "../assets/Features-background.png";
import aboutBackground from "../assets/about-background.png";
import howItWorksBackground from "../assets/how-it-works-background.png";
import footerBackground from "../assets/footer-background.png";

const photos = [
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=160&q=80",
  "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=160&q=80",
  "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=160&q=80",
];

const sectionBackground = (image, position = "center") => ({
  backgroundImage: `url(${image})`,
  backgroundPosition: position,
});

const PhotoStrip = () => (
  <div className="photo-strip">
    {photos.map((src) => (
      <img src={src} alt="" key={src} loading="lazy" />
    ))}
  </div>
);

function LandingPage() {
  return (
    <div className="landing-page">
      <Navbar />
      <main>
        <section
          className="landing-hero"
          id="home"
          style={sectionBackground(heroBackground, "center right")}
        >
          <div className="hero-copy">
            <p className="eyebrow">
              <Sparkles size={15} />
              Your digital memory, reimagined
            </p>
            <h1>
              Your memories
              <br />
              are scattered.
              <br />
              <span>Let's weave them together.</span>
            </h1>
            <p>
              Bring your Google Photos and device gallery together into one intelligent memory workspace. Rediscover moments through time, places, faces, and meaningful connections.
            </p>
            <div className="button-row">
              <Link className="primary-cta" to="/signup">
                Start Weaving <ArrowRight size={18} />
              </Link>
              <a className="outline-cta" href="#features">
                Learn More
              </a>
            </div>
            <div className="hero-trust">
              <div className="avatar-row">
                <img
                  src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=80&q=80"
                  alt=""
                />
                <img
                  src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=80&q=80"
                  alt=""
                />
                <img
                  src="https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=80&q=80"
                  alt=""
                />
              </div>
              <span>
                Trusted by memory keepers
                <br />
                who value what matters.
              </span>
            </div>
          </div>
        </section>
        <div className="scroll-prompt">
          SCROLL TO EXPLORE <ChevronDown size={16} />
        </div>

        <section
          className="landing-section features"
          id="features"
          style={sectionBackground(featuresBackground, "center")}
        >
          <header className="section-intro">
            <p className="eyebrow">Everything in one place</p>
            <h2>
              From scattered moments to
              <br />
              <em>meaningful memories.</em>
            </h2>
            <p>
              MemoryWeaver brings your digital memories together, understands
              their context, and helps you rediscover the moments that matter.
            </p>
          </header>
          <div className="feature-grid">
            <FeatureCard
              number="01"
              icon={Album}
              title="Collect"
              description="Bring photos, device archives, documents, and other digital moments together from different sources."
            >
              <div className="collect-art">
                <PhotoStrip />
                <span>
                  <Upload size={20} />
                </span>
              </div>
            </FeatureCard>
            <FeatureCard
              number="02"
              icon={Network}
              title="Understand"
              description="AI analyzes your memories and understands the people, places, events, and context behind them."
            >
              <div className="network-art">
                <b>*</b>
                <span />
                <span />
                <span />
              </div>
            </FeatureCard>
            <FeatureCard
              number="03"
              icon={Network}
              title="Connect"
              description="Discover relationships between moments scattered across different platforms and points in time."
            >
              <div className="connect-art">
                <PhotoStrip />
              </div>
            </FeatureCard>
            <FeatureCard
              number="04"
              icon={Search}
              title="Remember"
              description="Search naturally, ask questions, and rediscover memories without remembering exactly where they were stored."
            >
              <div className="search-art">
                <div>
                  <Search size={17} /> Search your memories...{" "}
                  <Sparkles size={16} />
                </div>
                <PhotoStrip />
              </div>
            </FeatureCard>
          </div>
        </section>

        <section
          className="landing-section works"
          id="how-it-works"
          style={sectionBackground(howItWorksBackground, "center")}
        >
          <header className="section-intro">
            <p className="eyebrow">How it works</p>
            <h2>
              Three steps.
              <br />
              <em>One connected story.</em>
            </h2>
            <p>
              Bring your memories together and let MemoryWeaver transform
              scattered digital moments into something you can explore and
              rediscover.
            </p>
          </header>
          <div className="steps-grid">
            <article className="step-card">
              <b>01</b>
              <span className="step-icon">
                <Image />
              </span>
              <h3>Connect</h3>
              <i />
              <p>
                Bring memories from your photos, geolocation logs, documents,
                and other digital sources into one place.
              </p>
              <div className="step-connect">
                <PhotoStrip />
                <span>
                  <Upload />
                </span>
              </div>
            </article>
            <article className="step-card">
              <b>02</b>
              <span className="step-icon">Cmd</span>
              <h3>Weave</h3>
              <i />
              <p>
                MemoryWeaver understands the context behind your moments and
                connects related memories across time and sources.
              </p>
              <div className="weave-art">
                <b>M</b>
                <MapPin />
                <Image />
                <CalendarDays />
                <UserRound />
              </div>
            </article>
            <article className="step-card">
              <b>03</b>
              <span className="step-icon">
                <Search />
              </span>
              <h3>Remember</h3>
              <i />
              <p>
                Ask questions, explore your timeline, and rediscover moments
                without remembering exactly where they were stored.
              </p>
              <div className="search-art">
                <div>
                  <Search size={17} /> Search your memories...{" "}
                  <Sparkles size={16} />
                </div>
                <PhotoStrip />
              </div>
            </article>
          </div>
        </section>

        <section
          className="landing-section about"
          id="about"
          style={sectionBackground(aboutBackground, "center")}
        >
          <div className="about-copy">
            <p className="eyebrow">About MemoryWeaver</p>
            <h2>
              Your digital life tells a story.
              <br />
              <em>MemoryWeaver helps you find it.</em>
            </h2>
            <p>
              Our memories no longer live in one place. They are scattered
              across photos, timelines, devices, and collections.
            </p>
            <p>
              MemoryWeaver brings those fragments together, understands how
              they relate, and turns them into a connected memory space that
              you can naturally explore.
            </p>
            <blockquote>
              Not another place to store your memories. A better way to
              understand and rediscover them.
            </blockquote>
          </div>
          <div className="about-visual">
            <div className="about-core">
              <b>M</b>
              <strong>MemoryWeaver</strong>
              <span>Connected Memory</span>
            </div>
            <div className="source-card source-photos">
              <Image /> <b>Photos</b>
              <PhotoStrip />
            </div>
            <div className="source-card source-places">
              <MapPin /> <b>Places</b>
              <div className="mini-map">* * *</div>
            </div>
            <div className="source-card source-gallery">
              <Album /> <b>Device Gallery</b>
              <PhotoStrip />
            </div>
            <div className="source-card source-moments">
              <CalendarDays /> <b>Moments</b>
              <PhotoStrip />
            </div>
          </div>
        </section>

        <section
          className="closing-cta"
          style={sectionBackground(footerBackground, "center")}
        >
          <p className="eyebrow">* Your memories are already there *</p>
          <h2>
            Start weaving
            <br />
            your <em>story.</em>
          </h2>
          <p>
            Bring your scattered digital moments together and
            <br />
            rediscover the stories hidden between them.
          </p>
          <div className="button-row">
            <Link className="primary-cta" to="/signup">
              Get Started <ArrowRight size={18} />
            </Link>
            <Link className="outline-cta green" to="/login">
              I already have an account
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

export default LandingPage;
