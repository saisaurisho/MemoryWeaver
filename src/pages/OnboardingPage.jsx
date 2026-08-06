import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authAPI, API_URL } from "../services/api";

import Input from "../components/Input";
import PasswordInput from "../components/PasswordInput";
import Button from "../components/Button";
import BrandLogo from "../components/BrandLogo";
import signupBackground from "../assets/Signup-Page-Background.png";
import { Loader2, ArrowRight, ArrowLeft, Check, X, AlertCircle } from "lucide-react";

const AVATAR_PRESETS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80"
];

function OnboardingPage() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profilePicture, setProfilePicture] = useState("");
  const [firstMemSpaceName, setFirstMemSpaceName] = useState("Personal");

  // Real-time username verification state
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState({ status: "", message: "" });

  // Load User Profile on Mount
  useEffect(() => {
    async function loadUser() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setCurrentUser(data.user);
          // Set initial profile picture from Google if present
          if (data.user.profilePicture) {
            setProfilePicture(data.user.profilePicture);
          }
        }
      } catch (err) {
        setSubmitError("Failed to authenticate session. Please login again.");
      } finally {
        setLoadingProfile(false);
      }
    }
    loadUser();
  }, []);

  // Username validation debounced
  useEffect(() => {
    if (!username) {
      setUsernameFeedback({ status: "", message: "" });
      return;
    }

    const trimmedUsername = username.trim().toLowerCase();
    if (trimmedUsername.length < 3 || trimmedUsername.length > 20) {
      setUsernameFeedback({
        status: "error",
        message: "Username must be between 3 and 20 characters."
      });
      return;
    }

    if (!/^[a-z0-9_]+$/.test(trimmedUsername)) {
      setUsernameFeedback({
        status: "error",
        message: "Only lowercase letters, numbers, and underscores are allowed."
      });
      return;
    }

    setUsernameChecking(true);
    const delay = setTimeout(async () => {
      try {
        const response = await fetch(`${API_URL}/auth/check-username?username=${trimmedUsername}`);
        const result = await response.json();
        
        if (!response.ok) {
          setUsernameFeedback({
            status: "error",
            message: result.message || "This username is reserved or invalid."
          });
        } else if (result.available) {
          setUsernameFeedback({
            status: "success",
            message: "✔ Username is available!"
          });
        } else {
          setUsernameFeedback({
            status: "taken",
            message: "❌ Username is already taken."
          });
        }
      } catch {
        setUsernameFeedback({
          status: "error",
          message: "Failed to verify username availability."
        });
      } finally {
        setUsernameChecking(false);
      }
    }, 500);

    return () => clearTimeout(delay);
  }, [username]);

  if (loadingProfile) {
    return (
      <div className="session-check" role="status" aria-live="polite">
        <Loader2 className="animate-spin" size={24} style={{ marginRight: "10px" }} />
        Setting up your onboarding workspace…
      </div>
    );
  }

  const isGoogleUser = currentUser?.authProviders && currentUser.authProviders.includes("google") && !currentUser.authProviders.includes("password");

  // Password Requirements Evaluation
  const passReqs = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>]/.test(password)
  };

  const getPasswordStrength = () => {
    let score = 0;
    if (passReqs.length) score++;
    if (passReqs.uppercase) score++;
    if (passReqs.lowercase) score++;
    if (passReqs.number) score++;
    if (passReqs.special) score++;
    return score;
  };

  const strengthScore = getPasswordStrength();
  const passwordsMatch = password && password === confirmPassword;

  // Step validation
  const canGoNext = () => {
    if (step === 1) return true;
    if (step === 2) return usernameFeedback.status === "success";
    if (step === 3) {
      if (!isGoogleUser) return true;
      return strengthScore === 5 && passwordsMatch;
    }
    if (step === 4) return true;
    if (step === 5) return true;
    return true;
  };

  const handleNext = () => {
    if (!canGoNext()) return;
    
    // For email users, we automatically skip Step 3 (Password)
    if (step === 2 && !isGoogleUser) {
      setStep(4);
    } else {
      setStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    // For email users, we automatically skip Step 3 (Password)
    if (step === 4 && !isGoogleUser) {
      setStep(2);
    } else {
      setStep((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setSubmitError("");

    const payload = {
      username: username.trim().toLowerCase(),
      displayName: currentUser?.displayName || currentUser?.name,
      profilePicture: profilePicture || "",
      firstMemSpaceName: firstMemSpaceName || "Personal"
    };

    if (isGoogleUser) {
      payload.password = password;
      payload.confirmPassword = confirmPassword;
    }

    try {
      await authAPI.completeProfile(payload);
      navigate("/dashboard");
    } catch (err) {
      setSubmitError(err.message || "Failed to complete profile. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render Left Side Progress Indicator
  const renderProgress = () => {
    const stepsList = [
      { num: 1, label: "Welcome" },
      { num: 2, label: "Username" },
      { num: 3, label: "Password", skip: !isGoogleUser },
      { num: 4, label: "Profile Picture" },
      { num: 5, label: "First Space" },
      { num: 6, label: "Finish" }
    ].filter(s => !s.skip);

    return (
      <div className="onboarding-steps-indicator" style={{ marginTop: "40px" }}>
        {stepsList.map((s, idx) => {
          let currentStepIndex = step;
          if (!isGoogleUser && step >= 4) {
            // Adjust step display index for email users since step 3 is skipped
            currentStepIndex = step - 1;
          }
          const isActive = idx + 1 === currentStepIndex;
          const isCompleted = idx + 1 < currentStepIndex;
          
          return (
            <div key={s.num} style={{ display: "flex", alignItems: "center", marginBottom: "20px" }}>
              <div style={{
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: isCompleted ? "#10b981" : (isActive ? "#7b4fd2" : "rgba(255, 255, 255, 0.2)"),
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "bold",
                fontSize: "12px",
                marginRight: "12px",
                border: isActive ? "2px solid #ffffff" : "none",
                transition: "all 0.3s ease"
              }}>
                {isCompleted ? <Check size={14} /> : idx + 1}
              </div>
              <span style={{
                color: isActive ? "#ffffff" : "rgba(255, 255, 255, 0.6)",
                fontWeight: isActive ? "600" : "400",
                fontSize: "14px",
                transition: "all 0.3s ease"
              }}>
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className="auth-page auth-page-signup"
      style={{ backgroundImage: `url(${signupBackground})` }}
    >
      {/* LEFT SIDE */}
      <div className="auth-visual">
        <Link to="/" className="auth-logo">
          <BrandLogo />
        </Link>

        <div className="auth-visual-content">
          <p className="auth-eyebrow">ONBOARDING JOURNEY</p>
          <h1>
            Weave your first
            <span> digital space.</span>
          </h1>
          <p>
            Let's customize your account properties before launching your main MemoryWeaver dashboard.
          </p>

          {renderProgress()}
        </div>
      </div>

      {/* RIGHT SIDE FORM CARD */}
      <div className="auth-form-side">
        <div className="auth-form-container" style={{ width: "min(100%, 520px)" }}>
          
          {submitError && (
            <div className="error-message auth-submit-error" style={{ marginBottom: "18px", display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertCircle size={16} />
              <span>{submitError}</span>
            </div>
          )}

          {/* STEP 1: WELCOME */}
          {step === 1 && (
            <div>
              <div className="auth-form-heading">
                <h2>Welcome to MemoryWeaver!</h2>
                <p style={{ marginTop: "12px" }}>
                  Let's complete your onboarding steps. You will configure your identity, secure your credentials, and establish your first space.
                </p>
              </div>
              <div style={{ marginTop: "24px" }}>
                <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.6" }}>
                  MemoryWeaver brings your scattered digital memories, conversations, locations, and photographs together in a single place.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: USERNAME */}
          {step === 2 && (
            <div>
              <div className="auth-form-heading">
                <h2>Choose a Username</h2>
                <p>Configure a unique username representing you on the network.</p>
              </div>
              
              <div style={{ marginTop: "24px" }}>
                <Input
                  label="Username"
                  name="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="e.g. wanderer_99"
                  autoComplete="off"
                />

                {usernameChecking && (
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "6px", display: "flex", alignItems: "center" }}>
                    <Loader2 className="animate-spin" size={12} style={{ marginRight: "6px" }} /> Checking availability…
                  </div>
                )}

                {!usernameChecking && usernameFeedback.message && (
                  <div style={{
                    fontSize: "12px",
                    fontWeight: "500",
                    marginTop: "6px",
                    color: usernameFeedback.status === "success" ? "#10b981" : "#ef4444"
                  }}>
                    {usernameFeedback.message}
                  </div>
                )}

                <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "12px", lineHeight: "1.4" }}>
                  Allowed: Lowercase letters, numbers, and underscores. Min 3, max 20 characters.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: PASSWORD (GOOGLE USERS ONLY) */}
          {step === 3 && isGoogleUser && (
            <div>
              <div className="auth-form-heading">
                <h2>Create account password</h2>
                <p>Create a password to allow standard email + password sign-in later.</p>
              </div>

              <div style={{ marginTop: "20px" }}>
                <PasswordInput
                  label="Password"
                  name="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a strong password"
                />

                {/* Password Strength Indicator */}
                {password && (
                  <div style={{ marginTop: "8px", marginBottom: "16px" }}>
                    <div style={{ display: "flex", gap: "4px", height: "6px", borderRadius: "3px", overflow: "hidden", background: "rgba(0,0,0,0.1)" }}>
                      <div style={{ flex: 1, background: strengthScore >= 1 ? (strengthScore <= 2 ? "#ef4444" : strengthScore <= 4 ? "#f59e0b" : "#10b981") : "transparent", transition: "all 0.3s ease" }}></div>
                      <div style={{ flex: 1, background: strengthScore >= 3 ? (strengthScore <= 4 ? "#f59e0b" : "#10b981") : "transparent", transition: "all 0.3s ease" }}></div>
                      <div style={{ flex: 1, background: strengthScore >= 5 ? "#10b981" : "transparent", transition: "all 0.3s ease" }}></div>
                    </div>
                    <span style={{ fontSize: "11px", display: "block", marginTop: "4px", fontWeight: "600", color: strengthScore <= 2 ? "#ef4444" : strengthScore <= 4 ? "#f59e0b" : "#10b981" }}>
                      {strengthScore <= 2 ? "Weak password" : strengthScore <= 4 ? "Medium password" : "Strong password"}
                    </span>
                  </div>
                )}

                {/* Live Password Policy List */}
                <div style={{ background: "rgba(0, 0, 0, 0.03)", padding: "12px", borderRadius: "8px", marginBottom: "20px" }}>
                  <span style={{ fontSize: "11px", fontWeight: "bold", display: "block", marginBottom: "6px", color: "var(--text-secondary)" }}>PASSWORD REQUIREMENTS:</span>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                    {[
                      { key: "length", label: "8+ Characters" },
                      { key: "uppercase", label: "Uppercase letter" },
                      { key: "lowercase", label: "Lowercase letter" },
                      { key: "number", label: "Number" },
                      { key: "special", label: "Special character" }
                    ].map((req) => (
                      <div key={req.key} style={{ display: "flex", alignItems: "center", fontSize: "11px", color: passReqs[req.key] ? "#10b981" : "var(--text-muted)" }}>
                        <span style={{ marginRight: "6px" }}>{passReqs[req.key] ? "✔" : "○"}</span>
                        {req.label}
                      </div>
                    ))}
                  </div>
                </div>

                <PasswordInput
                  label="Confirm Password"
                  name="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Verify your password"
                />

                {confirmPassword && (
                  <div style={{
                    fontSize: "11px",
                    fontWeight: "500",
                    marginTop: "6px",
                    color: passwordsMatch ? "#10b981" : "#ef4444"
                  }}>
                    {passwordsMatch ? "✔ Passwords match" : "❌ Passwords do not match"}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 4: PROFILE PICTURE */}
          {step === 4 && (
            <div>
              <div className="auth-form-heading">
                <h2>Set Profile Picture</h2>
                <p>Personalize your account visual avatar.</p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "20px", marginTop: "24px" }}>
                
                {/* Visual Avatar Preview */}
                <div style={{ position: "relative" }}>
                  {profilePicture ? (
                    <img
                      src={profilePicture}
                      alt="Avatar Preview"
                      style={{ width: "96px", height: "96px", borderRadius: "50%", objectFit: "cover", border: "3px solid #7b4fd2" }}
                    />
                  ) : (
                    <div style={{
                      width: "96px",
                      height: "96px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #7b4fd2, #4f587b)",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "36px",
                      fontWeight: "bold"
                    }}>
                      {currentUser?.name ? currentUser.name[0].toUpperCase() : "MW"}
                    </div>
                  )}

                  {profilePicture && (
                    <button
                      type="button"
                      onClick={() => setProfilePicture("")}
                      style={{
                        position: "absolute",
                        top: 0,
                        right: 0,
                        width: "24px",
                        height: "24px",
                        borderRadius: "50%",
                        background: "#ef4444",
                        color: "#ffffff",
                        border: "2px solid #ffffff",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 0
                      }}
                      title="Remove Picture"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Preset Avatars Selection */}
                <div style={{ width: "100%" }}>
                  <span style={{ fontSize: "12px", fontWeight: "bold", display: "block", marginBottom: "8px", color: "var(--text-secondary)", textAlign: "center" }}>
                    CHOOSE A PRESET AVATAR:
                  </span>
                  <div style={{ display: "flex", justifyContent: "center", gap: "8px", flexWrap: "wrap" }}>
                    {AVATAR_PRESETS.map((preset, idx) => (
                      <img
                        key={idx}
                        src={preset}
                        alt={`Preset ${idx + 1}`}
                        onClick={() => setProfilePicture(preset)}
                        style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "50%",
                          cursor: "pointer",
                          border: profilePicture === preset ? "3px solid #7b4fd2" : "2px solid transparent",
                          transition: "all 0.2s ease"
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Custom URL Input */}
                <div style={{ width: "100%", marginTop: "10px" }}>
                  <Input
                    label="Or use a custom Image URL"
                    name="profilePicture"
                    value={profilePicture}
                    onChange={(e) => setProfilePicture(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: FIRST MEMSPACE */}
          {step === 5 && (
            <div>
              <div className="auth-form-heading">
                <h2>Your First MemSpace</h2>
                <p>Create a space where your memories, notes, and collections will live.</p>
              </div>

              <div style={{ marginTop: "24px" }}>
                <Input
                  label="Space Name"
                  name="firstMemSpaceName"
                  value={firstMemSpaceName}
                  onChange={(e) => setFirstMemSpaceName(e.target.value)}
                  placeholder="e.g. Personal, Family, Journal"
                />

                <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: "1.5", marginTop: "12px" }}>
                  MemSpaces allow organizing different folders of memory fragments. You can create more spaces later or invite collaborators.
                </p>
              </div>
            </div>
          )}

          {/* STEP 6: FINISH / SUMMARY */}
          {step === 6 && (
            <div>
              <div className="auth-form-heading">
                <h2>Onboarding Completed!</h2>
                <p>Here is a summary of your account profile setup.</p>
              </div>

              <div style={{ background: "rgba(0, 0, 0, 0.02)", border: "1px solid rgba(0, 0, 0, 0.05)", borderRadius: "16px", padding: "20px", marginTop: "24px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
                  {profilePicture ? (
                    <img
                      src={profilePicture}
                      alt="Profile"
                      style={{ width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", border: "2px solid #7b4fd2" }}
                    />
                  ) : (
                    <div style={{
                      width: "64px",
                      height: "64px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #7b4fd2, #4f587b)",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "24px",
                      fontWeight: "bold"
                    }}>
                      {currentUser?.name ? currentUser.name[0].toUpperCase() : "MW"}
                    </div>
                  )}
                  <div>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "bold" }}>{currentUser?.displayName || currentUser?.name}</h3>
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}>{currentUser?.email}</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "12px", borderTop: "1px solid rgba(0, 0, 0, 0.08)", paddingTop: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Username:</span>
                    <strong style={{ color: "var(--text-primary)" }}>@{username}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Local Credentials:</span>
                    <strong style={{ color: "var(--text-primary)" }}>{isGoogleUser ? "Password Established" : "Password Configured"}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Default MemSpace:</span>
                    <strong style={{ color: "var(--text-primary)" }}>{firstMemSpaceName || "Personal"}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIONS / CONTROLS BUTTONS */}
          <div className="onboarding-controls" style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginTop: "30px" }}>
            {step > 1 && (
              <Button type="button" className="auth-submit outline" onClick={handleBack} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", width: "auto" }}>
                <ArrowLeft size={16} /> Back
              </Button>
            )}

            {step < 6 ? (
              <Button
                type="button"
                className="auth-submit"
                onClick={handleNext}
                disabled={!canGoNext()}
                style={{ marginLeft: "auto", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", width: step === 1 ? "100%" : "auto" }}
              >
                Continue <ArrowRight size={16} />
              </Button>
            ) : (
              <Button
                type="button"
                className="auth-submit"
                onClick={handleSubmit}
                disabled={isSubmitting}
                style={{ marginLeft: "auto", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", width: "auto" }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" size={16} /> Finishing…
                  </>
                ) : (
                  <>
                    Complete & Enter Dashboard <Check size={16} />
                  </>
                )}
              </Button>
            )}
          </div>

          <style>{`
            .session-check {
              display: flex;
              align-items: center;
              justify-content: center;
              height: 100dvh;
              font-size: 16px;
              color: var(--text-secondary);
              font-family: Inter, sans-serif;
            }
            .animate-spin {
              animation: spin 1s linear infinite;
            }
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            .auth-submit.outline {
              background: transparent;
              color: #7b4fd2;
              border: 1px solid #7b4fd2;
            }
            .auth-submit.outline:hover {
              background: rgba(123, 79, 210, 0.08);
            }
          `}</style>

        </div>
      </div>
    </div>
  );
}

export default OnboardingPage;
