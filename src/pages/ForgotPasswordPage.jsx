import { useState } from "react";
import { Link } from "react-router-dom";

import Input from "../components/Input";
import Button from "../components/Button";


function ForgotPasswordPage() {

  const [email, setEmail] = useState("");

  const [error, setError] = useState("");

  const [isSubmitted, setIsSubmitted] = useState(false);


  function handleChange(event) {

    setEmail(event.target.value);

    // Remove old error while user starts correcting input
    if (error) {
      setError("");
    }

  }


  function validateEmail() {

    if (!email.trim()) {

      setError(
        "Please enter your email."
      );

      return false;

    }


    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {

      setError(
        "Please enter a valid email address."
      );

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


    console.log(
      "Password reset requested for:",
      email
    );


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
    <div className="auth-page">

      {/* LEFT SIDE */}

      <div className="auth-visual">

        <Link
          to="/"
          className="auth-logo"
        >
          MemoryWeaver
        </Link>


        <div className="auth-visual-content">

          <p className="auth-eyebrow">
            FIND YOUR WAY BACK
          </p>

          <h1>
            Your memories aren't
            <span> going anywhere.</span>
          </h1>

          <p>
            Reset your password and get back
            to exploring the moments and stories
            you've brought together.
          </p>

        </div>


        <div className="auth-memory-visual">

          <div className="auth-orbit orbit-one"></div>

          <div className="auth-orbit orbit-two"></div>


          <div className="auth-memory-core">
            <span>◈</span>
          </div>


          <div className="auth-memory-node node-one">
            ✦
          </div>


          <div className="auth-memory-node node-two">
            ◫
          </div>


          <div className="auth-memory-node node-three">
            ◌
          </div>

        </div>

      </div>


      {/* RIGHT SIDE */}

      <div className="auth-form-side">

        <div className="auth-form-container">

          <div className="auth-form-heading">

            <p className="auth-mobile-logo">
              MemoryWeaver
            </p>


            {!isSubmitted ? (
              <>
                <h2>
                  Forgot your password?
                </h2>

                <p>
                  Enter your email and we'll send
                  you instructions to reset it.
                </p>
              </>
            ) : (
              <>
                <h2>
                  Check your inbox
                </h2>

                <p>
                  We've sent password reset
                  instructions to your email.
                </p>
              </>
            )}

          </div>


          {!isSubmitted ? (

            <form
              className="auth-form"
              onSubmit={handleSubmit}
            >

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


              <Button
                type="submit"
                className="auth-submit"
              >
                Send Reset Link
              </Button>

            </form>

          ) : (

            <div className="reset-success">

              <div className="success-icon">
                ✓
              </div>


              <p>
                If an account exists for
                <strong> {email}</strong>,
                you'll receive a password reset
                link shortly.
              </p>


              <Button
                type="button"
                className="auth-submit"
              >
                <Link
                  to="/login"
                  className="button-link"
                >
                  Back to Login
                </Link>
              </Button>


              <button
                type="button"
                className="resend-button"
                onClick={() =>
                  setIsSubmitted(false)
                }
              >
                Try another email
              </button>

            </div>

          )}


          {!isSubmitted && (

            <p className="auth-switch">

              Remember your password?

              <Link to="/login">
                Back to Login
              </Link>

            </p>

          )}

        </div>

      </div>

    </div>
  );
}


export default ForgotPasswordPage;