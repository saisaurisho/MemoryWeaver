import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import Input from "../components/Input";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/Button";
import { authAPI } from "../services/api";

function LoginPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    rememberMe: false,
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

    // Email validation
    if (!formData.email.trim()) {
      newErrors.email = "Please enter your email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address.";
    }

    // Password validation
    if (!formData.password) {
      newErrors.password = "Please enter your password.";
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
      await authAPI.login(formData.email, formData.password);
      navigate("/dashboard");
    } catch (err) {
      setSubmitError(err.message || "Invalid credentials, please try again.");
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
            WELCOME BACK
          </p>

          <h1>
            Your memories are
            <span> waiting for you.</span>
          </h1>

          <p>
            Continue exploring the moments,
            connections, and stories that make
            your memories uniquely yours.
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
              Welcome back
            </h2>

            <p>
              Sign in to continue to your memories.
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
              placeholder="Enter your password"
              error={errors.password}
              autoComplete="current-password"
            />


            <div className="login-options">

              <label className="checkbox-label">

                <input
                  type="checkbox"
                  name="rememberMe"
                  checked={formData.rememberMe}
                  onChange={handleChange}
                />

                <span>
                  Remember me
                </span>

              </label>


              <Link
                to="/forgot-password"
                className="forgot-password-link"
              >
                Forgot password?
              </Link>

            </div>


            <Button
              type="submit"
              className="auth-submit"
              disabled={isLoading}
            >
              {isLoading ? "Logging in..." : "Login"}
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

            Don't have an account?

            <Link to="/signup">
              Sign Up
            </Link>

          </p>

        </div>

      </div>

    </div>
  );
}


export default LoginPage;