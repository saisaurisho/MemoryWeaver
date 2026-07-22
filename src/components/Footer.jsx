import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="footer">

      <div className="footer-container">

        <div className="footer-brand">

          <Link
            to="/"
            className="footer-logo"
          >
            MemoryWeaver
          </Link>

          <p>
            Turn scattered digital moments into
            connected memories.
          </p>

        </div>


        <div className="footer-links">

          <div className="footer-column">

            <h4>Explore</h4>

            <a href="#features">
              Features
            </a>

            <a href="#how-it-works">
              How It Works
            </a>

            <a href="#about">
              About
            </a>

          </div>


          <div className="footer-column">

            <h4>Account</h4>

            <Link to="/login">
              Login
            </Link>

            <Link to="/signup">
              Sign Up
            </Link>

          </div>

        </div>

      </div>


      <div className="footer-bottom">

        <p>
          © 2026 MemoryWeaver
        </p>

        <p>
          Your memories. Connected.
        </p>

      </div>

    </footer>
  );
}

export default Footer;