import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import heroImage from "../assets/hero.png";
import FeatureCard from "../components/FeatureCard";
import Footer from "../components/Footer";

function LandingPage() {
  return (
    <div className="landing-page">
      <Navbar />

      <main>
        <section className="hero">
          <div className="hero-content">

            <p className="hero-label">
              YOUR DIGITAL MEMORY, REIMAGINED
            </p>

            <h1>
              Your memories are scattered.
              <span> Let's weave them together.</span>
            </h1>

            <p className="hero-description">
              Bring your photos, conversations, documents,
              and digital moments together into one intelligent
              memory space.
            </p>

            <div className="hero-actions">
              <Link to="/signup" className="primary-button">
                Start Weaving
              </Link>

              <Link
                to="#how-it-works"
                className="secondary-button"
              >
                Learn More
              </Link>
            </div>

          </div>

          <div className="hero-visual">
            <img
              src={heroImage}
              alt="MemoryWeaver memory visualization"
            />
          </div>
        </section>
        <section className="features-section" id="features">

  <div className="section-heading">

    <p className="section-label">
      EVERYTHING IN ONE PLACE
    </p>

    <h2>
      From scattered moments to
      <span> meaningful memories.</span>
    </h2>

    <p className="section-description">
      MemoryWeaver brings your digital memories together,
      understands their context, and helps you rediscover
      the moments that matter.
    </p>

  </div>


  <div className="features-grid">

    <FeatureCard
      number="01"
      icon="◫"
      title="Collect"
      description="Bring photos, conversations, documents, and other digital moments together from different sources."
    />

    <FeatureCard
      number="02"
      icon="✦"
      title="Understand"
      description="AI analyzes your memories and understands the people, places, events, and context behind them."
    />

    <FeatureCard
      number="03"
      icon="⌘"
      title="Connect"
      description="Discover relationships between moments scattered across different platforms and points in time."
    />

    <FeatureCard
      number="04"
      icon="⌕"
      title="Remember"
      description="Search naturally, ask questions, and rediscover memories without remembering exactly where they were stored."
    />

  </div>

</section>
<section className="how-section" id="how-it-works">

  <div className="section-heading">

    <p className="section-label">
      HOW IT WORKS
    </p>

    <h2>
      Three steps.
      <span> One connected story.</span>
    </h2>

    <p className="section-description">
      Bring your memories together and let MemoryWeaver
      transform scattered digital moments into something
      you can explore and rediscover.
    </p>

  </div>


  <div className="steps-container">

    <div className="step">

      <div className="step-top">
        <span className="step-number">
          01
        </span>

        <div className="step-icon">
          +
        </div>
      </div>

      <h3>Connect</h3>

      <p>
        Bring memories from your photos,
        conversations, documents, and other
        digital sources into one place.
      </p>

    </div>


    <div className="step-connector">
      <div className="connector-line"></div>

      <span>
        →
      </span>
    </div>


    <div className="step">

      <div className="step-top">
        <span className="step-number">
          02
        </span>

        <div className="step-icon">
          ✦
        </div>
      </div>

      <h3>Weave</h3>

      <p>
        MemoryWeaver understands the context
        behind your moments and connects related
        memories across time and sources.
      </p>

    </div>


    <div className="step-connector">
      <div className="connector-line"></div>

      <span>
        →
      </span>
    </div>


    <div className="step">

      <div className="step-top">
        <span className="step-number">
          03
        </span>

        <div className="step-icon">
          ⌕
        </div>
      </div>

      <h3>Remember</h3>

      <p>
        Ask questions, explore your timeline,
        and rediscover moments without remembering
        exactly where they were stored.
      </p>

    </div>

  </div>

</section>
<section className="about-section" id="about">

  <div className="about-container">

    <div className="about-content">

      <p className="section-label">
        ABOUT MEMORYWEAVER
      </p>

      <h2>
        Your digital life tells a story.
        <span> MemoryWeaver helps you find it.</span>
      </h2>

      <p className="about-description">
        Our memories no longer live in one place. They are
        scattered across photos, conversations, documents,
        platforms, and devices.
      </p>

      <p className="about-description">
        MemoryWeaver brings those fragments together,
        understands how they relate, and turns them into
        a connected memory space that you can naturally
        explore.
      </p>

      <div className="about-highlight">

        <div className="highlight-line"></div>

        <p>
          Not another place to store your memories.
          A better way to understand and rediscover them.
        </p>

      </div>

    </div>


    <div className="about-visual">

      <div className="memory-source source-one">
        <span>▧</span>
        <p>Photos</p>
      </div>

      <div className="memory-source source-two">
        <span>◌</span>
        <p>Conversations</p>
      </div>

      <div className="memory-source source-three">
        <span>▤</span>
        <p>Documents</p>
      </div>

      <div className="memory-source source-four">
        <span>✦</span>
        <p>Moments</p>
      </div>


      <div className="memory-core">

        <div className="core-glow"></div>

        <div className="core-content">
          <span className="core-icon">
            ◈
          </span>

          <strong>
            MemoryWeaver
          </strong>

          <p>
            Connected Memory
          </p>
        </div>

      </div>


      <div className="memory-connection connection-one"></div>
      <div className="memory-connection connection-two"></div>
      <div className="memory-connection connection-three"></div>
      <div className="memory-connection connection-four"></div>

    </div>

  </div>

</section>
<section className="final-cta">

  <div className="cta-glow"></div>

  <div className="cta-content">

    <p className="section-label">
      YOUR MEMORIES ARE ALREADY THERE
    </p>

    <h2>
      Start weaving your
      <span> story.</span>
    </h2>

    <p>
      Bring your scattered digital moments together
      and rediscover the stories hidden between them.
    </p>

    <div className="cta-actions">

      <Link
        to="/signup"
        className="primary-button"
      >
        Get Started
      </Link>

      <Link
        to="/login"
        className="secondary-button"
      >
        I already have an account
      </Link>

    </div>

  </div>

</section>
      </main>
      <Footer />
    </div>
  );
}

export default LandingPage;