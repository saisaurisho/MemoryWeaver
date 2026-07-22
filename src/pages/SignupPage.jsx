import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import Input from "../components/Input";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/Button";
import { authAPI } from "../services/api";

function SignupPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    terms: false,
  });

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState(false);

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    const newErrors = {};

    // Name validation
    if (!formData.name.trim()) {
      newErrors.name = "Please enter your name.";
    } else if (formData.name.trim().length < 2) {
      newErrors.name = "Name must contain at least 2 characters.";
    }

    // Email validation
    if (!formData.email.trim()) {
      newErrors.email = "Please enter your email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address.";
    }

    // Password validation
    if (!formData.password) {
      newErrors.password = "Please create a password.";
    } else if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters.";
    } else if (!/[A-Z]/.test(formData.password)) {
      newErrors.password = "Include at least one uppercase letter.";
    } else if (!/[a-z]/.test(formData.password)) {
      newErrors.password = "Include at least one lowercase letter.";
    } else if (!/[0-9]/.test(formData.password)) {
      newErrors.password = "Include at least one number.";
    }

    // Confirm password
    if (!formData.confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    // Terms
    if (!formData.terms) {
      newErrors.terms = "You must agree before continuing.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    const isValid = validateForm();
    if (!isValid) {
      return;
    }

    setIsLoading(true);
    try {
      await authAPI.signup(formData.name, formData.email, formData.password);
      navigate("/dashboard");
    } catch (err) {
      setSubmitError(err.message || "Failed to create account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleLogin(name, email) {
    setIsLoading(true);
    setIsGoogleModalOpen(false);
    setSubmitError("");
    try {
      await authAPI.googleLogin(name, email);
      navigate("/dashboard");
    } catch (err) {
      setSubmitError(err.message || "Failed to sign in with Google.");
    } finally {
      setIsLoading(false);
    }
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
            YOUR MEMORIES. CONNECTED.
          </p>

          <h1>
            Every memory is a
            <span> piece of your story.</span>
          </h1>

          <p>
            Bring your scattered digital moments
            together and create a memory space that
            grows with you.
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

            <h2>
              Create your account
            </h2>

            <p>
              Start weaving your memories together.
            </p>

          </div>


          <form
            className="auth-form"
            onSubmit={handleSubmit}
          >
            {submitError && (
              <div className="error-message" style={{ marginBottom: "1rem", display: "block" }}>
                {submitError}
              </div>
            )}

            <Input
              label="Full Name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="Enter your full name"
              error={errors.name}
              autoComplete="name"
            />


            <Input
              label="Email"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="name@example.com"
              error={errors.email}
              autoComplete="email"
            />


            <PasswordInput
              label="Password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Create a password"
              error={errors.password}
              autoComplete="new-password"
            />


            <PasswordInput
              label="Confirm Password"
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="Confirm your password"
              error={errors.confirmPassword}
              autoComplete="new-password"
            />


            <div className="terms-container">

              <label className="checkbox-label">

                <input
                  type="checkbox"
                  name="terms"
                  checked={formData.terms}
                  onChange={handleChange}
                />

                <span>
                  I agree to the Terms of Service
                  and Privacy Policy.
                </span>

              </label>


              {errors.terms && (
                <span className="error-message">
                  {errors.terms}
                </span>
              )}

            </div>


            <Button
              type="submit"
              className="auth-submit"
              disabled={isLoading}
            >
              {isLoading ? "Creating Account..." : "Create Account"}
            </Button>

            <div className="auth-divider" style={{ textAlign: "center", margin: "15px 0", color: "#555560", fontSize: "0.78rem" }}>
              <span>OR</span>
            </div>

            <button
              type="button"
              className="google-login-btn"
              onClick={() => setIsGoogleModalOpen(true)}
              disabled={isLoading}
            >
              <img
                src="https://www.svgrepo.com/show/355037/google.svg"
                alt="Google Logo"
                className="google-icon"
              />
              Continue with Google
            </button>

          </form>

          {isGoogleModalOpen && (
            <div className="google-modal-backdrop" onClick={() => setIsGoogleModalOpen(false)}>
              <div className="google-modal-container" onClick={(e) => e.stopPropagation()}>
                <div className="google-modal-header">
                  <img src="https://www.svgrepo.com/show/355037/google.svg" alt="Google Logo" className="google-logo-large" />
                  <h3>Sign in with Google</h3>
                  <p>to continue to MemoryWeaver</p>
                </div>
                
                <div className="google-accounts-list">
                  <button
                    className="google-account-item"
                    onClick={() => handleGoogleLogin("Google User", "google.user@gmail.com")}
                  >
                    <div className="google-avatar-circle">G</div>
                    <div className="google-account-details">
                      <strong>Google User</strong>
                      <span>google.user@gmail.com</span>
                    </div>
                  </button>
                  
                  <button
                    className="google-account-item"
                    onClick={() => handleGoogleLogin("Saisaran", "saisaran.dev@gmail.com")}
                  >
                    <div className="google-avatar-circle">S</div>
                    <div className="google-account-details">
                      <strong>Saisaran</strong>
                      <span>saisaran.dev@gmail.com</span>
                    </div>
                  </button>
                </div>

                <div className="google-modal-footer">
                  <button className="google-cancel-btn" onClick={() => setIsGoogleModalOpen(false)}>Cancel</button>
                </div>
              </div>
            </div>
          )}


          <p className="auth-switch">

            Already have an account?

            <Link to="/login">
              Login
            </Link>

          </p>

        </div>

      </div>

    </div>
  );
}


export default SignupPage;