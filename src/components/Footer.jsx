import { Link } from "react-router-dom";
import { AtSign, Heart, Mail, Send } from "lucide-react";
import BrandLogo from "./BrandLogo";

function Footer() {
  return (
    <footer className="landing-footer">
      <div className="footer-grid">
        <div>
          <Link to="/" className="footer-brand">
            <BrandLogo />
          </Link>
          <p>
            Turn scattered digital moments into
            <br />
            connected memories.
          </p>
          <div className="socials">
            <Send size={17} />
            <AtSign size={17} />
            <Mail size={17} />
          </div>
        </div>
        <div>
          <h4>Explore</h4>
          <a href="#features">Features</a>
          <a href="#how-it-works">How It Works</a>
          <a href="#about">About</a>
        </div>
        <div>
          <h4>Account</h4>
          <Link to="/login">Login</Link>
          <Link to="/signup">Sign Up</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 MemoryWeaver</span>
        <span>
          Your memories. Connected.
          <Heart size={19} />
        </span>
      </div>
    </footer>
  );
}

export default Footer;
