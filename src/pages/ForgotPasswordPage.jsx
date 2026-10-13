import { useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

import Input from "../components/Input";
import Button from "../components/Button";
import BrandLogo from "../components/BrandLogo";
import forgotPasswordBackground from "../assets/Forgot-Password-Background.png";

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);

  function handleChange(event) {
    setEmail(event.target.value);

    if (error) {
      setError("");
    }
  }

  function validateEmail() {
    if (!email.trim()) {
      setError("Please enter your email.");
      return false;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return false;
    }

    setError("");
    return true;
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!validateEmail()) {
      return;
    }

    /*
      Backend integration later:

      POST /api/auth/forgot-password

      {
        email
      }
    */

    setIsSubmitted(true);
  }

  return (
    <div
      className="auth-page auth-page-forgot"
      style={{ backgroundImage: `url(${forgotPasswordBackground})` }}
    >
      <div className="auth-visual">
        <Link to="/" className="auth-logo">
          <BrandLogo />
        </Link>

        <div className="auth-visual-content">
          <p className="auth-eyebrow">FIND YOUR WAY BACK</p>
          <h1>
            Your memories aren't
            <span> going anywhere.</span>
          </h1>
          <p>
            Reset your password and get back to exploring the moments and
            stories you've brought together.
          </p>
        </div>

        <div className="auth-memory-visual">
          <div className="auth-orbit orbit-one"></div>
          <div className="auth-orbit orbit-two"></div>
          <div className="auth-memory-core">
            <span>M</span>
          </div>
          <div className="auth-memory-node node-one">*</div>
          <div className="auth-memory-node node-two">o</div>
          <div className="auth-memory-node node-three">+</div>
        </div>
      </div>

      <div className="auth-form-side">
        <div className="auth-form-container">
          <div className="auth-form-heading">
            <div className="auth-mobile-logo">
              <BrandLogo />
            </div>

            {!isSubmitted ? (
              <>
                <h2>Forgot your password?</h2>
                <p>Enter your email and we'll send you instructions to reset it.</p>
              </>
            ) : (
              <>
                <h2>Check your inbox</h2>
                <p>We've sent password reset instructions to your email.</p>
              </>
            )}
          </div>

          {!isSubmitted ? (
            <form className="auth-form" onSubmit={handleSubmit}>
              <Input
                label="Email"
                type="email"
                name="email"
                value={email}
                onChange={handleChange}
                placeholder="name@example.com"
                error={error}
                autoComplete="email"
              />

              <Button type="submit" className="auth-submit">
                Send Reset Link
              </Button>
            </form>
          ) : (
            <div className="reset-success">
              <div className="success-icon" aria-hidden="true">
                <Check size={20} strokeWidth={2.5} />
              </div>

              <p>
                If an account exists for
                <strong> {email}</strong>, you'll receive a password reset link
                shortly.
              </p>

              <Link
                to="/login"
                className="app-button auth-submit"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  textDecoration: "none"
                }}
              >
                Back to Login
              </Link>

              <button
                type="button"
                className="resend-button"
                onClick={() => setIsSubmitted(false)}
              >
                Try another email
              </button>
            </div>
          )}

          {!isSubmitted && (
            <p className="auth-switch">
              Remember your password?
              <Link to="/login">Back to Login</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default ForgotPasswordPage;
