import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authAPI, API_URL } from "../services/api";
import { useAuth } from "../context/AuthContext";

import Input from "../components/Input";
import Button from "../components/Button";
import BrandLogo from "../components/BrandLogo";
import signupBackground from "../assets/Signup-Page-Background.png";
import { Loader2, ArrowRight, ArrowLeft, Check, X, AlertCircle, Upload } from "lucide-react";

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
  const fileInputRef = useRef(null);
  const { user, isInitializing, updateUser } = useAuth();
  const [currentUser, setCurrentUser] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Prevent completed users from re-entering onboarding
  useEffect(() => {
    if (!isInitializing && user?.onboardingComplete) {
      navigate("/dashboard", { replace: true });
    }
  }, [isInitializing, user?.onboardingComplete, navigate]);

  // Form State
  const [username, setUsername] = useState("");
  const [profilePicture, setProfilePicture] = useState("");
  const [firstMemSpaceName, setFirstMemSpaceName] = useState("Personal");

  // Picture source selection for Google users: "google" | "device" | "preset" | "url"
  const [pictureSource, setPictureSource] = useState("google");

  // Real-time username verification state
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState({ status: "", message: "" });

  // Load User Profile on Mount
  useEffect(() => {
    async function loadUser() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          if (data.user.onboardingComplete) {
            updateUser(data.user);
            navigate("/dashboard", { replace: true });
            return;
          }
          setCurrentUser(data.user);
          if (data.user.profilePicture) {
            setProfilePicture(data.user.profilePicture);
            setPictureSource("google");
          }
        }
      } catch {
        setSubmitError("Failed to authenticate session. Please login again.");
      } finally {
        setLoadingProfile(false);
      }
    }
    loadUser();
  }, [updateUser, navigate]);

  // Username validation debounced
  useEffect(() => {
    if (!username) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUsernameFeedback({ status: "", message: "" });
      return;
    }

    const trimmed = username.trim().toLowerCase();
    if (trimmed.length < 3 || trimmed.length > 20) {
      setUsernameFeedback({ status: "error", message: "Username must be between 3 and 20 characters." });
      return;
    }

    if (!/^[a-z0-9_]+$/.test(trimmed)) {
      setUsernameFeedback({ status: "error", message: "Only lowercase letters, numbers, and underscores are allowed." });
      return;
    }

    setUsernameChecking(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${API_URL}/auth/check-username?username=${trimmed}`);
        const result = await response.json();
        if (!response.ok) {
          setUsernameFeedback({ status: "error", message: result.message || "This username is reserved or invalid." });
        } else if (result.available) {
          setUsernameFeedback({ status: "success", message: "\u2714 Username is available!" });
        } else {
          setUsernameFeedback({ status: "taken", message: "\u274c Username is already taken." });
        }
      } catch {
        setUsernameFeedback({ status: "error", message: "Failed to verify username availability." });
      } finally {
        setUsernameChecking(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [username]);

  if (loadingProfile || isInitializing) {
    return (
      <div className="session-check" role="status" aria-live="polite">
        <Loader2 className="animate-spin" size={24} style={{ marginRight: "10px" }} />
        Setting up your onboarding workspace…
      </div>
    );
  }

  const isGoogleUser = currentUser?.authProviders?.includes("google") &&
    !currentUser.authProviders.includes("password");

  const googlePictureUrl = isGoogleUser ? currentUser?.profilePicture : null;

  // Step validation
  const canGoNext = () => {
    if (step === 1) return true;
    if (step === 2) return usernameFeedback.status === "success";
    if (step === 3) return true;
    if (step === 4) return true;
    return true;
  };

  const handleNext = () => {
    if (!canGoNext()) return;
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setStep(prev => prev - 1);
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

    try {
      const data = await authAPI.completeProfile(payload);
      if (data && data.user) {
        updateUser(data.user);
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setSubmitError(err.message || "Failed to complete profile. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle device file upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setProfilePicture(ev.target.result);
      setPictureSource("device");
    };
    reader.readAsDataURL(file);
  };

  // Left-side progress indicator
  const renderProgress = () => {
    const stepsList = [
      { num: 1, label: "Welcome" },
      { num: 2, label: "Username" },
      { num: 3, label: "Profile Picture" },
      { num: 4, label: "First Space" },
      { num: 5, label: "Finish" }
    ];

    return (
      <div className="onboarding-steps-indicator" style={{ marginTop: "36px", display: "flex", flexDirection: "column", gap: "18px" }}>
        {stepsList.map((s, idx) => {
          const isActive = idx + 1 === step;
          const isCompleted = idx + 1 < step;
          return (
            <div key={s.num} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              <div
                style={{
                  boxSizing: "border-box",
                  width: "32px",
                  height: "32px",
                  minWidth: "32px",
                  borderRadius: "50%",
                  background: isCompleted ? "#10b981" : (isActive ? "#7b4fd2" : "rgba(255, 255, 255, 0.6)"),
                  color: isCompleted || isActive ? "#ffffff" : "#4f587b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "700",
                  fontSize: "13px",
                  border: isCompleted ? "2px solid #10b981" : (isActive ? "2px solid #7b4fd2" : "2px solid rgba(79, 88, 123, 0.25)"),
                  boxShadow: isActive
                    ? "0 0 0 4px rgba(123, 79, 210, 0.18), 0 6px 14px rgba(123, 79, 210, 0.28)"
                    : (isCompleted ? "0 4px 10px rgba(16, 185, 129, 0.25)" : "none"),
                  flexShrink: 0,
                  transition: "all 0.25s ease",
                }}
              >
                {isCompleted ? <Check size={16} strokeWidth={2.8} /> : idx + 1}
              </div>
              <span
                style={{
                  color: isActive ? "#7b4fd2" : (isCompleted ? "#172049" : "#4f587b"),
                  fontWeight: isActive ? "700" : (isCompleted ? "600" : "500"),
                  fontSize: "15px",
                  letterSpacing: "-0.2px",
                  lineHeight: "1.4",
                  opacity: isActive || isCompleted ? 1 : 0.88,
                  transition: "all 0.25s ease",
                }}
              >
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
            Let&apos;s customize your account properties before launching your main MemoryWeaver dashboard.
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
                  Let&apos;s complete your onboarding steps. You will configure your identity
                  and establish your first space.
                </p>
              </div>
              <div style={{ marginTop: "24px" }}>
                <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.6" }}>
                  MemoryWeaver brings your scattered digital memories, conversations, locations,
                  and photographs together in a single place.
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
                    <Loader2 className="animate-spin" size={12} style={{ marginRight: "6px" }} /> Checking availability\u2026
                  </div>
                )}

                {!usernameChecking && usernameFeedback.message && (
                  <div style={{
                    fontSize: "12px", fontWeight: "500", marginTop: "6px",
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

          {/* STEP 3: PROFILE PICTURE */}
          {step === 3 && (
            <div>
              <div className="auth-form-heading">
                <h2>Set Profile Picture</h2>
                <p>Personalize your account with an avatar.</p>
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "20px", marginTop: "24px" }}>

                {/* Avatar Preview */}
                <div style={{ position: "relative" }}>
                  {profilePicture ? (
                    <img
                      src={profilePicture}
                      alt="Avatar Preview"
                      style={{ width: "96px", height: "96px", borderRadius: "50%", objectFit: "cover", border: "3px solid #7b4fd2" }}
                    />
                  ) : (
                    <div style={{
                      width: "96px", height: "96px", borderRadius: "50%",
                      background: "linear-gradient(135deg, #7b4fd2, #4f587b)",
                      color: "#ffffff", display: "flex", alignItems: "center",
                      justifyContent: "center", fontSize: "36px", fontWeight: "bold"
                    }}>
                      {currentUser?.name ? currentUser.name[0].toUpperCase() : "MW"}
                    </div>
                  )}
                  {profilePicture && (
                    <button
                      type="button"
                      onClick={() => { setProfilePicture(""); setPictureSource("preset"); }}
                      style={{
                        position: "absolute", top: 0, right: 0,
                        width: "24px", height: "24px", borderRadius: "50%",
                        background: "#ef4444", color: "#ffffff",
                        border: "2px solid #ffffff", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center", padding: 0
                      }}
                      title="Remove Picture"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Source selector for Google users */}
                {isGoogleUser && googlePictureUrl && (
                  <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-secondary)", textAlign: "center" }}>CHOOSE PHOTO SOURCE:</span>
                    <div style={{ display: "flex", gap: "8px", flexDirection: "column" }}>
                      {[
                        { key: "google", label: "Keep my Google photo", icon: "\uD83D\uDCA0", desc: "Use the profile photo from your Google account" },
                        { key: "device", label: "Upload from device", icon: "\uD83D\uDCF7", desc: "Choose a photo from your computer or phone" },
                        { key: "preset", label: "Choose a preset", icon: "\uD83C\uDFAD", desc: "Pick one of the available avatar illustrations" },
                      ].map(opt => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setPictureSource(opt.key);
                            if (opt.key === "google") setProfilePicture(googlePictureUrl);
                            else if (opt.key === "device") { setProfilePicture(""); fileInputRef.current?.click(); }
                            else setProfilePicture("");
                          }}
                          style={{
                            display: "flex", alignItems: "center", gap: "12px",
                            padding: "10px 14px", borderRadius: "10px",
                            background: pictureSource === opt.key ? "rgba(123,79,210,0.08)" : "var(--bg-tertiary, rgba(0,0,0,0.03))",
                            border: pictureSource === opt.key ? "2px solid #7b4fd2" : "1px solid var(--border-color, #e5e7eb)",
                            cursor: "pointer", textAlign: "left", transition: "all 0.15s ease",
                          }}
                        >
                          <span style={{ fontSize: "20px" }}>{opt.icon}</span>
                          <div>
                            <div style={{ fontWeight: "600", fontSize: "13px", color: "var(--text-primary)" }}>{opt.label}</div>
                            <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{opt.desc}</div>
                          </div>
                          {pictureSource === opt.key && <Check size={16} style={{ marginLeft: "auto", color: "#7b4fd2", flexShrink: 0 }} />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Non-Google users: Upload from device */}
                {!isGoogleUser && (
                  <div style={{ width: "100%" }}>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        width: "100%", padding: "10px 14px", borderRadius: "10px",
                        background: pictureSource === "device" ? "rgba(123,79,210,0.08)" : "var(--bg-tertiary, rgba(0,0,0,0.03))",
                        border: pictureSource === "device" ? "2px solid #7b4fd2" : "1px dashed var(--border-color, #e5e7eb)",
                        cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                        gap: "8px", color: "var(--text-secondary)", fontSize: "13px", fontWeight: "600",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <Upload size={15} /> Upload from device
                    </button>
                  </div>
                )}

                {/* Hidden file input */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleFileUpload}
                />

                {/* Preset Avatars (always shown unless Google "keep" is selected) */}
                {!(isGoogleUser && pictureSource === "google") && (
                  <div style={{ width: "100%" }}>
                    <span style={{ fontSize: "12px", fontWeight: "bold", display: "block", marginBottom: "8px", color: "var(--text-secondary)", textAlign: "center" }}>
                      {isGoogleUser ? (pictureSource === "preset" ? "SELECT A PRESET:" : "OR PICK A PRESET:") : "OR CHOOSE A PRESET:"}
                    </span>
                    <div style={{ display: "flex", justifyContent: "center", gap: "8px", flexWrap: "wrap" }}>
                      {AVATAR_PRESETS.map((preset, idx) => (
                        <img
                          key={idx}
                          src={preset}
                          alt={`Preset ${idx + 1}`}
                          onClick={() => { setProfilePicture(preset); setPictureSource("preset"); }}
                          style={{
                            width: "48px", height: "48px", borderRadius: "50%", cursor: "pointer",
                            border: profilePicture === preset ? "3px solid #7b4fd2" : "2px solid transparent",
                            transition: "all 0.2s ease"
                          }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* URL input — for all users */}
                <div style={{ width: "100%", marginTop: "4px" }}>
                  <Input
                    label="Or paste an image URL"
                    name="profilePicture"
                    value={profilePicture.startsWith("data:") ? "" : profilePicture}
                    onChange={(e) => { setProfilePicture(e.target.value); setPictureSource("url"); }}
                    placeholder="https://example.com/avatar.jpg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: FIRST MEMSPACE */}
          {step === 4 && (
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
                  MemSpaces allow organizing different folders of memory fragments. You can create more
                  spaces later or invite collaborators.
                </p>
              </div>
            </div>
          )}

          {/* STEP 5: FINISH / SUMMARY */}
          {step === 5 && (
            <div>
              <div className="auth-form-heading">
                <h2>Onboarding Completed!</h2>
                <p>Here is a summary of your account profile setup.</p>
              </div>

              <div style={{ background: "rgba(0,0,0,0.02)", border: "1px solid rgba(0,0,0,0.05)", borderRadius: "16px", padding: "20px", marginTop: "24px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px" }}>
                  {profilePicture ? (
                    <img src={profilePicture} alt="Profile"
                      style={{ width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", border: "2px solid #7b4fd2" }} />
                  ) : (
                    <div style={{
                      width: "64px", height: "64px", borderRadius: "50%",
                      background: "linear-gradient(135deg, #7b4fd2, #4f587b)",
                      color: "#ffffff", display: "flex", alignItems: "center",
                      justifyContent: "center", fontSize: "24px", fontWeight: "bold"
                    }}>
                      {currentUser?.name ? currentUser.name[0].toUpperCase() : "MW"}
                    </div>
                  )}
                  <div>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "bold" }}>{currentUser?.displayName || currentUser?.name}</h3>
                    <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}>{currentUser?.email}</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "12px", borderTop: "1px solid rgba(0,0,0,0.08)", paddingTop: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Username:</span>
                    <strong style={{ color: "var(--text-primary)" }}>@{username}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Sign-in method:</span>
                    <strong style={{ color: "var(--text-primary)" }}>
                      {isGoogleUser ? "Google" : "Email + Password"}
                    </strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                    <span style={{ color: "var(--text-secondary)" }}>Default MemSpace:</span>
                    <strong style={{ color: "var(--text-primary)" }}>{firstMemSpaceName || "Personal"}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIONS */}
          <div className="onboarding-controls" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px", marginTop: "32px", width: "100%" }}>
            {step > 1 ? (
              <Button
                type="button"
                className="onboarding-btn onboarding-btn-back"
                onClick={handleBack}
                disabled={isSubmitting}
              >
                <ArrowLeft size={16} /> Back
              </Button>
            ) : <div />}

            {step < 5 ? (
              <Button
                type="button"
                className="onboarding-btn onboarding-btn-continue"
                onClick={handleNext}
                disabled={!canGoNext()}
                style={step === 1 ? { marginLeft: "auto" } : undefined}
              >
                Continue <ArrowRight size={16} />
              </Button>
            ) : (
              <Button
                type="button"
                className="onboarding-btn onboarding-btn-continue onboarding-btn-finish"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" size={16} />
                    <span>Finishing...</span>
                  </>
                ) : (
                  <>
                    <span>Complete &amp; Enter Dashboard</span>
                    <ArrowRight size={16} />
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
            .onboarding-btn {
              height: 48px;
              padding: 0 24px;
              border-radius: 16px;
              font-size: 15px;
              font-weight: 600;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
              cursor: pointer;
              transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;
              white-space: nowrap;
              box-sizing: border-box;
            }
            .onboarding-btn-back {
              background: #ffffff;
              color: #4f587b;
              border: 1.5px solid #dcd7eb;
              box-shadow: 0 4px 12px rgba(23, 32, 73, 0.04);
            }
            .onboarding-btn-back:hover:not(:disabled) {
              background: rgba(123, 79, 210, 0.06);
              border-color: #7b4fd2;
              color: #7b4fd2;
              transform: translateY(-1px);
            }
            .onboarding-btn-back:disabled {
              opacity: 0.5;
              cursor: not-allowed;
              transform: none;
            }
            .onboarding-btn-continue {
              background: linear-gradient(135deg, #7b4fd2, #9b5ae0 72%, #c562c3);
              color: #ffffff;
              border: 1.5px solid transparent;
              box-shadow: 0 10px 22px rgba(123, 79, 210, 0.22);
            }
            .onboarding-btn-continue:hover:not(:disabled) {
              transform: translateY(-1px);
              box-shadow: 0 14px 28px rgba(123, 79, 210, 0.3);
            }
            .onboarding-btn-continue:disabled {
              opacity: 0.55;
              cursor: not-allowed;
              transform: none;
              box-shadow: none;
            }
            .onboarding-btn-finish {
              min-width: 250px;
            }
          `}</style>

        </div>
      </div>
    </div>
  );
}

export default OnboardingPage;
