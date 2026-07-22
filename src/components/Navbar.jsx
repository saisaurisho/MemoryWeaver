import { Link } from "react-router-dom";

function Navbar() {
  return (
    <nav className="navbar">
      <Link to="/" className="navbar-logo">
        MemoryWeaver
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