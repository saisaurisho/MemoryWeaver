import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";

import Input from "../components/Input";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/Button";
import { authAPI } from "../services/api";
import BrandLogo from "../components/BrandLogo";
import loginBackground from "../assets/Login-Page-Background.png";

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

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    const newErrors = {};

    if (!formData.email.trim()) {
      newErrors.email = "Please enter your email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address.";
    }

    if (!formData.password) {
      newErrors.password = "Please enter your password.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      await authAPI.login(formData.email, formData.password);
      navigate("/dashboard",{ replace: true });
    } catch (err) {
      setSubmitError(err.message || "Invalid credentials, please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSuccess(credentialResponse) {
    setIsLoading(true);
    setSubmitError("");

    try {
      await authAPI.googleLogin(credentialResponse.credential);
      navigate("/dashboard",{ replace: true });
    } catch (err) {
      setSubmitError(err.message || "Failed to sign in with Google.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      className="auth-page auth-page-login"
      style={{ backgroundImage: `url(${loginBackground})` }}
    >
      <div className="auth-visual">
        <Link to="/" className="auth-logo">
          <BrandLogo />
        </Link>
        <div className="auth-visual-content">
          <p className="auth-eyebrow">WELCOME BACK</p>
          <h1>
            Your memories are
            <span> waiting for you.</span>
          </h1>
          <p>
            Continue exploring the moments, connections, and stories that make
            your memories uniquely yours.
          </p>
        </div>

        <div className="auth-memory-visual">
          <div className="auth-orbit orbit-one"></div>
          <div className="auth-orbit orbit-two"></div>
          <div className="auth-memory-core">
            <span>M</span>
          </div><div className="auth-memory-node node-one">*</div>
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
            <h2>Welcome back</h2>
            <p>Sign in to continue to your memories.</p>
          </div>
          <form className="auth-form" onSubmit={handleSubmit}>
            {submitError && (
              <div className="error-message auth-submit-error">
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
                <span>Remember me</span>
              </label>

              <Link to="/forgot-password" className="forgot-password-link">
                Forgot password?
              </Link>
            </div>

            <Button type="submit" className="auth-submit" disabled={isLoading}>
              {isLoading ? "Logging in..." : "Login"}
            </Button>

            <div className="auth-divider">
              <span>OR</span>
            </div>

            <div className="google-login-container">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() => setSubmitError("Google login failed.")}
                type="standard"
                theme="outline"
                size="large"
                shape="pill"
                text="continue_with"
                logo_alignment="left"
                width="100%"
                containerProps={{ className: "google-login-shell" }}
              />
            </div>
          </form>
          <p className="auth-switch">
            Don't have an account?
            <Link to="/signup">Sign Up</Link>
          </p>
        </div >
      </div >
    </div >
  );
}

export default LoginPage;
