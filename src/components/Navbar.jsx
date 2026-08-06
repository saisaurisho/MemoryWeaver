import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import BrandLogo from "./BrandLogo";

const links = [
  ["home", "Home"],
  ["features", "Features"],
  ["how-it-works", "How It Works"],
  ["about", "About"],
];

function Navbar() {
  const [activeSection, setActiveSection] = useState("home");
  const linkRefs = useRef({});
  const linksRef = useRef(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, opacity: 0 });

  useEffect(() => {
    const sectionIds = ["home", ...links.map(([id]) => id)];
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visible[0]) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-22% 0px -62% 0px", threshold: [0, 0.2, 0.5] },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateIndicator = () => {
      const activeLink = linkRefs.current[activeSection];
      const container = linksRef.current;

      if (!activeLink || !container) {
        setIndicator((previous) => ({ ...previous, opacity: 0 }));
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const linkRect = activeLink.getBoundingClientRect();

      setIndicator({
        left: linkRect.left - containerRect.left,
        width: linkRect.width,
        opacity: 1,
      });
    };

    const frame = window.requestAnimationFrame(updateIndicator);
    window.addEventListener("resize", updateIndicator);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateIndicator);
    };
  }, [activeSection]);

  const handleNavigation = (id, event) => {
    event?.preventDefault();
    setActiveSection(id);

    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header className="landing-nav-wrap">
      <nav className="landing-nav" aria-label="Primary navigation">
        <a href="#home" className="landing-brand" onClick={(event) => handleNavigation("home", event)}><BrandLogo /></a>
        <div className="landing-nav-links" ref={linksRef}>
          <span
            className="landing-nav-indicator"
            style={{
              opacity: indicator.opacity,
              width: `${indicator.width}px`,
              transform: `translateX(${indicator.left}px)`,
            }}
          />
          {links.map(([id, label]) => (
            <a
              href={`#${id}`}
              key={id}
              ref={(node) => {
                if (node) {
                  linkRefs.current[id] = node;
                }
              }}
              className={activeSection === id ? "is-active" : undefined}
              onClick={(event) => handleNavigation(id, event)}
            >
              {label}
            </a>
          ))}
        </div>
        <div className="landing-nav-actions"><Link to="/login">Login</Link><Link className="landing-start" to="/signup">Get Started <ArrowRight size={18} /></Link></div>
      </nav>
    </header>
  );
}

export default Navbar;
