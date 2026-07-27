import { Link } from "react-router-dom";

function Navbar() {
  return (
    <nav className="navbar">
      <Link to="/" className="navbar-logo">
        <svg className="woven-m-logo" viewBox="0 0 24 24">
          <path className="thread-blue" d="M3,19 C5,19 6,5 9,13 C12,21 13,7 16,15 C18,21 20,21 21,19" />
          <path className="thread-sage" d="M5,19 C7,19 8,6 11,14 C13,20 15,6 18,15 C19,19 20,19 20,19" />
          <path className="thread-amber" d="M4,17 C6,17 7,4 10,12 C13,20 14,8 17,13 C18,17 19,17 19,17" />
        </svg>
        <span>MemoryWeaver</span>
      </Link>

      <div className="navbar-links">
        <a href="#features">Features</a>
        <a href="#how-it-works">How It Works</a>
        <a href="#about">About</a>
      </div>

      <div className="navbar-actions">
        <Link to="/login" className="login-link">
          Login
        </Link>

        <Link to="/signup" className="signup-button">
          Get Started
        </Link>
      </div>
    </nav>
  );
}

export default Navbar;