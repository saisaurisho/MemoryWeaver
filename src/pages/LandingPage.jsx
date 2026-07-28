import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import FeatureCard from "../components/FeatureCard";
import Footer from "../components/Footer";

function AnimatedMemoryNetwork() {
  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    let animId;
    const tick = () => {
      setPulse((prev) => (prev + 0.5) % 100);
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="memory-network-container" style={{ position: "relative", width: "100%", height: "100%", minHeight: "450px" }}>
      <svg className="memory-network-svg" viewBox="0 0 500 500" style={{ width: "100%", height: "100%", overflow: "visible" }}>
        <defs>
          <radialGradient id="centerGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.4" />
            <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
          </radialGradient>
          <filter id="glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Glow under central node */}
        <circle cx="250" cy="250" r="130" fill="url(#centerGlow)" />

        {/* Connection threads (organic curved paths) */}
        {/* Thread 1: Photos */}
        <path d="M 80,120 Q 130,220 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 80,120 Q 130,220 250,250" fill="none" stroke="var(--accent-secondary)" strokeWidth="2.5" strokeDasharray="12, 60" strokeDashoffset={-pulse * 2.5} filter="url(#glow)" />

        {/* Thread 2: Chats */}
        <path d="M 420,100 Q 340,160 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 420,100 Q 340,160 250,250" fill="none" stroke="var(--accent-color)" strokeWidth="2.5" strokeDasharray="15, 70" strokeDashoffset={-pulse * 2} filter="url(#glow)" />

        {/* Thread 3: Places / Maps */}
        <path d="M 100,380 Q 200,320 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 100,380 Q 200,320 250,250" fill="none" stroke="var(--emotion-color)" strokeWidth="2.5" strokeDasharray="18, 80" strokeDashoffset={-pulse * 3} filter="url(#glow)" />

        {/* Thread 4: Documents */}
        <path d="M 400,380 Q 310,290 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 400,380 Q 310,290 250,250" fill="none" stroke="var(--accent-secondary)" strokeWidth="2.5" strokeDasharray="14, 65" strokeDashoffset={-pulse * 1.8} filter="url(#glow)" />

        {/* Thread 5: Video */}
        <path d="M 250,60 Q 220,150 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 250,60 Q 220,150 250,250" fill="none" stroke="var(--accent-color)" strokeWidth="2.5" strokeDasharray="20, 85" strokeDashoffset={-pulse * 2.2} filter="url(#glow)" />

        {/* Thread 6: Voice Notes */}
        <path d="M 60,250 Q 150,240 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 60,250 Q 150,240 250,250" fill="none" stroke="var(--accent-secondary)" strokeWidth="2" strokeDasharray="10, 50" strokeDashoffset={-pulse * 2.8} filter="url(#glow)" />

        {/* Thread 7: People */}
        <path d="M 430,250 Q 330,260 250,250" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeOpacity="0.25" />
        <path d="M 430,250 Q 330,260 250,250" fill="none" stroke="var(--emotion-color)" strokeWidth="2" strokeDasharray="12, 55" strokeDashoffset={-pulse * 1.5} filter="url(#glow)" />

        {/* Floating Organic Nodes */}
        {/* Photos */}
        <g transform="translate(80, 120)" className="floating-node-slow" style={{ animation: "float-slow 7s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--accent-primary)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Polaroid card */}
          <path d="M-12,-15 H12 V12 H-12 Z" fill="none" stroke="var(--text-primary)" strokeWidth="1.5"/>
          <line x1="-12" y1="5" x2="12" y2="5" stroke="var(--text-primary)" strokeWidth="1" />
          <circle cx="-5" cy="-5" r="3" fill="var(--accent-secondary)" />
          <path d="M-10,5 L-4,-2 L1,3 L6,-4 L10,5" fill="none" stroke="var(--text-primary)" strokeWidth="1" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Photos</text>
        </g>

        {/* Chats */}
        <g transform="translate(420, 100)" className="floating-node-mid" style={{ animation: "float-mid 5s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--accent-color)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Overlapping chat speech bubbles */}
          <path d="M-14,-10 H4 V2 H-6 L-11,7 L-11,2 H-14 Z" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <path d="M-4,-2 H12 V8 H6 L2,12 L2,8 H-4 Z" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Chats</text>
        </g>

        {/* Videos */}
        <g transform="translate(250, 60)" className="floating-node-fast" style={{ animation: "float-fast 4s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--accent-secondary)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Video Film canister or camera */}
          <rect x="-12" y="-10" width="24" height="18" rx="3" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <polygon points="12,-4 20,-9 20,7 12,2" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <circle cx="-3" cy="-1" r="2.5" fill="var(--accent-secondary)" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Videos</text>
        </g>

        {/* Maps / Places */}
        <g transform="translate(100, 380)" className="floating-node-mid" style={{ animation: "float-mid 5s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--emotion-color)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Map Pin with organic location curve */}
          <path d="M-10,-10 C-10,-20 10,-20 10,-10 C10,0 0,14 0,14 C0,14 -10,0 -10,-10 Z" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <circle cx="0" cy="-10" r="3.5" fill="var(--emotion-color)" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Maps</text>
        </g>

        {/* Documents */}
        <g transform="translate(400, 380)" className="floating-node-slow" style={{ animation: "float-slow 7s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--accent-secondary)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Folded editorial paper doc */}
          <path d="M-10,-14 H5 L12,-7 V14 H-10 Z" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <line x1="-6" y1="-4" x2="6" y2="-4" stroke="var(--text-primary)" strokeWidth="1.5" />
          <line x1="-6" y1="2" x2="6" y2="2" stroke="var(--text-primary)" strokeWidth="1.5" />
          <line x1="-6" y1="8" x2="2" y2="8" stroke="var(--text-primary)" strokeWidth="1.5" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Documents</text>
        </g>

        {/* Voice Notes */}
        <g transform="translate(60, 250)" className="floating-node-mid" style={{ animation: "float-mid 6s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--accent-primary)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Audio wave */}
          <line x1="-12" y1="0" x2="-12" y2="4" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="-7" y1="-8" x2="-7" y2="8" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="-2" y1="-14" x2="-2" y2="14" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="3" y1="-6" x2="3" y2="6" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="8" y1="-12" x2="8" y2="12" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="13" y1="0" x2="13" y2="4" stroke="var(--text-primary)" strokeWidth="1.5" strokeLinecap="round" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">Audio</text>
        </g>

        {/* People */}
        <g transform="translate(430, 250)" className="floating-node-fast" style={{ animation: "float-fast 5s ease-in-out infinite alternate" }}>
          <circle r="36" fill="var(--bg-card)" stroke="var(--emotion-color)" strokeWidth="1" filter="url(#glow)" />
          {/* Custom illustration: Two layered hand-drawn faces/avatars */}
          <circle cx="-5" cy="-2" r="6" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <path d="M-13,10 C-13,6 -9,5 -5,5 C-1,5 3,6 3,10" fill="none" stroke="var(--text-primary)" strokeWidth="1.5" />
          <circle cx="7" cy="2" r="5" fill="none" stroke="var(--accent-secondary)" strokeWidth="1.5" />
          <path d="M1,12 C1,9 4,8 7,8 C10,8 13,9 13,12" fill="none" stroke="var(--accent-secondary)" strokeWidth="1.5" />
          <text y="48" textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="700" fontFamily="'Manrope', sans-serif">People</text>
        </g>

        {/* Central Core: Weaving Picture & Video Frame */}
        <g transform="translate(250, 250)" className="floating-node-core">
          <defs>
            <clipPath id="centerClip">
              <rect x="-42" y="-42" width="84" height="84" rx="16" />
            </clipPath>
          </defs>

          {/* Glow backdrop behind frame */}
          <rect x="-47" y="-47" width="94" height="94" rx="20" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" filter="url(#glow)" />
          <rect x="-44" y="-44" width="88" height="88" rx="18" fill="none" stroke="var(--accent-secondary)" strokeWidth="1.2" strokeDasharray="6, 6" style={{ animation: "spin 20s linear infinite" }} />

          {/* Cycling picture gallery */}
          <g clipPath="url(#centerClip)">
            <image
              href="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=150&auto=format&fit=crop"
              x="-42"
              y="-42"
              width="84"
              height="84"
              preserveAspectRatio="xMidYMid slice"
              style={{ animation: "imageFade1 12s infinite", position: "absolute" }}
            />
            <image
              href="https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?q=80&w=150&auto=format&fit=crop"
              x="-42"
              y="-42"
              width="84"
              height="84"
              preserveAspectRatio="xMidYMid slice"
              style={{ animation: "imageFade2 12s infinite", position: "absolute" }}
            />
            <image
              href="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=150&auto=format&fit=crop"
              x="-42"
              y="-42"
              width="84"
              height="84"
              preserveAspectRatio="xMidYMid slice"
              style={{ animation: "imageFade3 12s infinite", position: "absolute" }}
            />
            {/* Video overlay shade */}
            <rect x="-42" y="-42" width="84" height="84" fill="rgba(0, 0, 0, 0.2)" />
          </g>

          {/* Video play trigger symbol */}
          <g transform="translate(0, 0)" style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.3))" }}>
            <circle cx="0" cy="0" r="14" fill="rgba(255, 255, 255, 0.95)" />
            <polygon points="-3,-5 6,0 -3,5" fill="var(--accent-primary)" />
          </g>

          <text y="58" textAnchor="middle" fill="var(--text-primary)" fontSize="9" fontWeight="800" letterSpacing="0.8" fontFamily="'Manrope', sans-serif">WEAVING STORY...</text>
        </g>
      </svg>
    </div>
  );
}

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
              Bring your photos, locations, documents,
              and digital moments together into one intelligent,
              organic memory workspace.
            </p>

            <div className="hero-actions">
              <Link to="/signup" className="primary-button">
                Start Weaving
              </Link>

              <Link to="#how-it-works" className="secondary-button">
                Learn More
              </Link>
            </div>
          </div>

          <div className="hero-visual" style={{ animation: "fadeUp 900ms cubic-bezier(0.16, 1, 0.3, 1) forwards" }}>
            <AnimatedMemoryNetwork />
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
              icon={
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-primary)"}}>
                  {/* Custom Editorial Graphic: A hand picking up/folding/arranging square memories */}
                  <path d="M3,5 A2,2 0 0,1 5,3 H12 L19,10 V19 A2,2 0 0,1 17,21 H5 A2,2 0 0,1 3,19 Z" />
                  <path d="M9,9 A2,2 0 0,1 11,7 H17 L21,11 V17 A2,2 0 0,1 19,19" strokeOpacity="0.5" />
                  <circle cx="8" cy="14" r="2.5" fill="var(--accent-primary)" />
                </svg>
              }
              title="Collect"
              description="Bring photos, device archives, documents, and other digital moments together from different sources."
            />

            <FeatureCard
              number="02"
              icon={
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-secondary)"}}>
                  {/* Custom Editorial Graphic: Intelligent lens revealing connections */}
                  <circle cx="12" cy="12" r="7" />
                  <path d="M12,5 L12,19" strokeDasharray="3, 3" />
                  <path d="M5,12 L19,12" strokeDasharray="3, 3" />
                  <path d="M12,12 M8,8 Q12,12 16,16" />
                  <path d="M16,8 Q12,12 8,16" />
                </svg>
              }
              title="Understand"
              description="AI analyzes your memories and understands the people, places, events, and context behind them."
            />

            <FeatureCard
              number="03"
              icon={
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-color)"}}>
                  {/* Custom Editorial Graphic: Connected nodes in an organic mesh */}
                  <path d="M3,12 C8,12 6,3 12,3 C18,3 16,12 21,12" />
                  <path d="M3,12 C8,12 8,21 12,21 C16,21 16,12 21,12" strokeDasharray="2, 2" />
                  <circle cx="12" cy="3" r="2" fill="var(--accent-color)" />
                  <circle cx="12" cy="21" r="2" fill="var(--accent-color)" />
                  <circle cx="3" cy="12" r="2" fill="var(--accent-color)" />
                  <circle cx="21" cy="12" r="2" fill="var(--accent-color)" />
                </svg>
              }
              title="Connect"
              description="Discover relationships between moments scattered across different platforms and points in time."
            />

            <FeatureCard
              number="04"
              icon={
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--emotion-color)"}}>
                  {/* Custom Editorial Graphic: Rediscover book / story opening */}
                  <path d="M4,19.5 A2.5,2.5 0 0,1 6.5,17 H20" />
                  <path d="M6.5,2 H20 V22 H6.5 A2.5,2.5 0 0,1 4,19.5 V4.5 A2.5,2.5 0 0,1 6.5,2 Z" />
                  <path d="M8,7 H16 M8,12 H14" strokeWidth="1" />
                </svg>
              }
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
            <div className="step" style={{ animation: "fadeUp 500ms ease-out forwards" }}>
              <div className="step-top">
                <span className="step-number">01</span>
                <div className="step-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-primary)"}}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="16" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                </div>
              </div>
              <h3>Connect</h3>
              <p>
                Bring memories from your photos,
                geolocation logs, documents, and other
                digital sources into one place.
              </p>
            </div>

            <div className="step-connector">
              <svg width="60" height="24" viewBox="0 0 60 24" fill="none" style={{ overflow: "visible" }}>
                <path d="M 0,12 Q 30,0 60,12" stroke="var(--accent-primary)" strokeWidth="1.5" strokeDasharray="4, 4" fill="none" />
                <path d="M 0,12 Q 30,0 60,12" stroke="var(--accent-primary)" strokeWidth="2" strokeLinecap="round" strokeDasharray="10, 50" strokeDashoffset="-20" fill="none" />
              </svg>
            </div>

            <div className="step" style={{ animation: "fadeUp 500ms ease-out forwards", animationDelay: "150ms" }}>
              <div className="step-top">
                <span className="step-number">02</span>
                <div className="step-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-secondary)"}}>
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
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
              <svg width="60" height="24" viewBox="0 0 60 24" fill="none" style={{ overflow: "visible" }}>
                <path d="M 0,12 Q 30,24 60,12" stroke="var(--accent-secondary)" strokeWidth="1.5" strokeDasharray="4, 4" fill="none" />
                <path d="M 0,12 Q 30,24 60,12" stroke="var(--accent-secondary)" strokeWidth="2" strokeLinecap="round" strokeDasharray="10, 50" strokeDashoffset="-10" fill="none" />
              </svg>
            </div>

            <div className="step" style={{ animation: "fadeUp 500ms ease-out forwards", animationDelay: "300ms" }}>
              <div className="step-top">
                <span className="step-number">03</span>
                <div className="step-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--emotion-color)"}}>
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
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
                scattered across photos, timelines, documents,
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
                <span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-primary)"}}>
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                </span>
                <p>Photos</p>
              </div>

              <div className="memory-source source-two">
                <span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--emotion-color)"}}>
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <p>Geotags</p>
              </div>

              <div className="memory-source source-three">
                <span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-secondary)"}}>
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </span>
                <p>Documents</p>
              </div>

              <div className="memory-source source-four">
                <span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-color)"}}>
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                </span>
                <p>Moments</p>
              </div>

              <div className="memory-core">
                <div className="core-glow"></div>
                <div className="core-content">
                  <span className="core-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{color: "var(--accent-color)"}}>
                      <path d="M3,19 C5,19 6,5 9,13 C12,21 13,7 16,15 C18,21 20,21 21,19" />
                      <path d="M5,19 C7,19 8,6 11,14 C13,20 15,6 18,15 C19,19 20,19 20,19" style={{stroke: "var(--accent-primary)"}} />
                    </svg>
                  </span>
                  <strong>MemoryWeaver</strong>
                  <p>Connected Memory</p>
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

            <p style={{ color: "var(--text-secondary)" }}>
              Bring your scattered digital moments together
              and rediscover the stories hidden between them.
            </p>

            <div className="cta-actions">
              <Link to="/signup" className="primary-button">
                Get Started
              </Link>

              <Link to="/login" className="secondary-button">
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