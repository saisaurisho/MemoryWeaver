import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import BrandLogo from "./BrandLogo";

const links = [
  ["features", "Features"],
  ["how-it-works", "How It Works"],
  ["about", "About"],
];

function Navbar() {
  const [activeSection, setActiveSection] = useState("home");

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

  const handleNavigation = (id) => setActiveSection(id);

  return (
    <header className="landing-nav-wrap">
      <nav className="landing-nav" aria-label="Primary navigation">
        <a href="#home" className="landing-brand" onClick={() => handleNavigation("home")}><BrandLogo /></a>
        <div className="landing-nav-links">{links.map(([id, label]) => <a href={`#${id}`} key={id} className={activeSection === id ? "is-active" : undefined} onClick={() => handleNavigation(id)}>{label}</a>)}</div>
        <div className="landing-nav-actions"><Link to="/login">Login</Link><Link className="landing-start" to="/signup">Get Started <ArrowRight size={18} /></Link></div>
      </nav>
    </header>
  );
}

export default Navbar;
