import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";

import Input from "../components/Input";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/Button";
import { authAPI } from "../services/api";
import BrandLogo from "../components/BrandLogo";
import signupBackground from "../assets/Signup-Page-Background.png";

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

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = "Please enter your name.";
    } else if (formData.name.trim().length < 2) {
      newErrors.name = "Name must contain at least 2 characters.";
    }

    if (!formData.email.trim()) {
      newErrors.email = "Please enter your email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address.";
    }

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

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    if (!formData.terms) {
      newErrors.terms = "You must agree before continuing.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  // Route to /onboarding if user hasn't completed it, else /dashboard
  function routeAfterAuth(data) {
    const user = data?.user;
    if (user && user.onboardingComplete === false) {
      navigate("/onboarding", { replace: true });
    } else {
      navigate("/dashboard", { replace: true });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const data = await authAPI.signup(formData.name, formData.email, formData.password);
      routeAfterAuth(data);
    } catch (err) {
      setSubmitError(err.message || "Failed to create account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleGoogleSuccess(credentialResponse) {
    setIsLoading(true);
    setSubmitError("");
    try {
      const data = await authAPI.googleLogin(credentialResponse.credential);
      routeAfterAuth(data);
    } catch (err) {
      setSubmitError(err.message || "Failed to sign in with Google.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div
      className="auth-page auth-page-signup"
      style={{ backgroundImage: `url(${signupBackground})` }}
    >
      <div className="auth-visual">
        <Link to="/" className="auth-logo">
          <BrandLogo />
        </Link>

        <div className="auth-visual-content">
          <p className="auth-eyebrow">YOUR MEMORIES. CONNECTED.</p>
          <h1>
            Every memory is a
            <span> piece of your story.</span>
          </h1>
          <p>
            Bring your scattered digital moments together and create a memory
            space that grows with you.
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
            <h2>Create your account</h2>
            <p>Start weaving your memories together.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {submitError && (
              <div className="error-message auth-submit-error">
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
                <span>I agree to the Terms of Service and Privacy Policy.</span>
              </label>

              {errors.terms && (
                <span className="error-message">{errors.terms}</span>
              )}
            </div>

            <Button type="submit" className="auth-submit" disabled={isLoading}>
              {isLoading ? "Creating Account..." : "Create Account"}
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
                text="signup_with"
                logo_alignment="left"
                width="100%"
                containerProps={{ className: "google-login-shell" }}
              />
            </div>
          </form>

          <p className="auth-switch">
            Already have an account?
            <Link to="/login">Login</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default SignupPage;
