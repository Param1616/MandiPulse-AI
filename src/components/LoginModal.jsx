import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "./Toast";
import {
  X,
  Store,
  ShoppingBag,
  Mail,
  Lock,
  User,
  Phone,
  Building,
  MapPin,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function LoginModal({ onLoginSuccess }) {
  const {
    showLoginModal,
    closeLogin,
    loginModalMode,
    setLoginModalMode,
    loginModalRole,
    setLoginModalRole,
    login,
    signup,
    loginDemoAccount,
  } = useAuth();
  const toast = useToast();
  const backdropRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Sign In state
  const [loginMethod, setLoginMethod] = useState("email"); // "email" | "phone"
  const [loginForm, setLoginForm] = useState({
    email: "",
    phone: "",
    password: "",
  });

  // Sign Up state
  const [signupForm, setSignupForm] = useState({
    name: "",
    email: "",
    phone: "",
    company_name: "",
    location: "Nashik, MH",
    role: "seller",
    password: "",
    confirmPassword: "",
  });

  const sanitizePhoneDigits = (val) => String(val || "").replace(/\D/g, "").slice(0, 10);

  // Lock body scroll and listen for Escape key
  useEffect(() => {
    if (!showLoginModal) return;

    // Lock background scrolling
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Escape key listener
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        closeLogin();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showLoginModal, closeLogin]);

  if (!showLoginModal) return null;

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) {
      closeLogin();
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (loginMethod === "phone") {
      if (!/^\d{10}$/.test(loginForm.phone)) {
        setError("Please enter a valid 10-digit phone number (e.g. 9820111111).");
        return;
      }
      if (!loginForm.password) {
        setError("Please provide your password.");
        return;
      }
    } else if (!loginForm.email || !loginForm.password) {
      setError("Please provide both email and password.");
      return;
    }
    setLoading(true);
    try {
      const credentials =
        loginMethod === "phone" ? { phone: loginForm.phone } : loginForm.email;
      const res = await login(credentials, loginForm.password);
      toast(`Welcome back, ${res.user.name}!`, "success");
      if (onLoginSuccess) onLoginSuccess(res.user.role);
    } catch (err) {
      setError(err.message || "Invalid credentials. Please verify your details and password.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!signupForm.name || !signupForm.email || !signupForm.password) {
      setError("Name, email and password are required.");
      return;
    }

    if (!/^\d{10}$/.test(signupForm.phone)) {
      setError("Phone number must be exactly 10 digits (e.g. 9820111111).");
      return;
    }

    if (signupForm.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (signupForm.password !== signupForm.confirmPassword) {
      setError("Passwords do not match. Please re-enter.");
      return;
    }

    setLoading(true);
    try {
      const res = await signup({
        name: signupForm.name,
        email: signupForm.email,
        phone: `+91-${signupForm.phone.slice(0, 5)}-${signupForm.phone.slice(5)}`,
        company_name: signupForm.company_name,
        location: signupForm.location,
        role: loginModalRole,
        password: signupForm.password,
      });

      toast(`Account created! Welcome to MandiPulse, ${res.user.name}.`, "success");
      if (onLoginSuccess) onLoginSuccess(res.user.role);
    } catch (err) {
      setError(err.message || "Failed to create account. Email may already be in use.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (targetRole) => {
    setError("");
    setLoading(true);
    try {
      await loginDemoAccount(targetRole);
      toast(`Logged in as Demo ${targetRole === "seller" ? "Farmer (Ramesh Sharma)" : "Buyer (Priya Patel)"}`, "success");
      if (onLoginSuccess) onLoginSuccess(targetRole);
    } catch (err) {
      setError(err.message || "Failed to log in with demo account.");
    } finally {
      setLoading(false);
    }
  };

  const modalNode = (
    <div
      ref={backdropRef}
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={handleBackdropClick}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.55)",
        backdropFilter: "blur(6px)",
        padding: "16px",
      }}
    >
      <div
        className="modal-box bg-white rounded-2xl shadow-2xl w-full max-w-md border border-stone-200"
        style={{
          maxWidth: "480px",
          width: "100%",
          backgroundColor: "#ffffff",
          borderRadius: "20px",
          boxShadow: "0 25px 60px -15px rgba(0, 0, 0, 0.35)",
          border: "1px solid #e5e7eb",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
          animation: "modalFadeIn 180ms ease-out",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid #f3f4f6",
            background: "linear-gradient(135deg, #ffffff 0%, #f7fdf9 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: "10px",
                background: loginModalRole === "seller" ? "#ecfdf5" : "#e0f2fe",
                color: loginModalRole === "seller" ? "#166534" : "#0369a1",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1px solid ${loginModalRole === "seller" ? "#a7f3d0" : "#bae6fd"}`,
              }}
            >
              {loginModalRole === "seller" ? <Store size={22} /> : <ShoppingBag size={22} />}
            </div>
            <div>
              <h2 style={{ fontSize: 18, margin: 0, color: "#111827", fontWeight: 700 }}>
                {loginModalMode === "signup"
                  ? `Register as a ${loginModalRole === "seller" ? "Seller / Farmer" : "Commercial Buyer"}`
                  : `Sign In to MandiPulse AI`}
              </h2>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "#6b7280" }}>
                {loginModalRole === "seller"
                  ? "Sell farm surplus, set price floors & manage bidding"
                  : "Procure verified fresh surplus & deploy AI buying agents"}
              </p>
            </div>
          </div>

          <button
            onClick={closeLogin}
            aria-label="Close modal"
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#6b7280",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              transition: "all 150ms ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#f3f4f6";
              e.currentTarget.style.color = "#111827";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "#6b7280";
            }}
          >
            <X size={19} />
          </button>
        </div>

        {/* Role Selector & Tab Switches */}
        <div
          style={{
            padding: "12px 20px",
            backgroundColor: "#faf9f5",
            borderBottom: "1px solid #e5e7eb",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {/* Target Role Selector */}
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.04em", display: "block", marginBottom: 6 }}>
              Select Your Role
            </span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <button
                type="button"
                onClick={() => setLoginModalRole("seller")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "8px 12px",
                  borderRadius: "10px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 150ms ease",
                  border: loginModalRole === "seller" ? "2px solid #166534" : "1px solid #d1d5db",
                  backgroundColor: loginModalRole === "seller" ? "#ecfdf5" : "#ffffff",
                  color: loginModalRole === "seller" ? "#14532d" : "#4b5563",
                  boxShadow: loginModalRole === "seller" ? "0 2px 4px rgba(22, 101, 52, 0.12)" : "none",
                }}
              >
                <Store size={15} />
                <span>Seller / Farmer</span>
              </button>

              <button
                type="button"
                onClick={() => setLoginModalRole("buyer")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "8px 12px",
                  borderRadius: "10px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 150ms ease",
                  border: loginModalRole === "buyer" ? "2px solid #0369a1" : "1px solid #d1d5db",
                  backgroundColor: loginModalRole === "buyer" ? "#f0f9ff" : "#ffffff",
                  color: loginModalRole === "buyer" ? "#0369a1" : "#4b5563",
                  boxShadow: loginModalRole === "buyer" ? "0 2px 4px rgba(3, 105, 161, 0.12)" : "none",
                }}
              >
                <ShoppingBag size={15} />
                <span>Wholesale Buyer</span>
              </button>
            </div>
          </div>

          {/* Mode Switcher Tabs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              backgroundColor: "#e5e7eb",
              padding: "3px",
              borderRadius: "10px",
              gap: 4,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setLoginModalMode("login");
                setError("");
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                fontSize: 13,
                fontWeight: loginModalMode === "login" ? 700 : 500,
                border: "none",
                cursor: "pointer",
                transition: "all 150ms ease",
                backgroundColor: loginModalMode === "login" ? "#ffffff" : "transparent",
                color: loginModalMode === "login" ? "#111827" : "#6b7280",
                boxShadow: loginModalMode === "login" ? "0 1px 3px rgba(0, 0, 0, 0.1)" : "none",
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginModalMode("signup");
                setError("");
              }}
              style={{
                padding: "6px 12px",
                borderRadius: "8px",
                fontSize: 13,
                fontWeight: loginModalMode === "signup" ? 700 : 500,
                border: "none",
                cursor: "pointer",
                transition: "all 150ms ease",
                backgroundColor: loginModalMode === "signup" ? "#ffffff" : "transparent",
                color: loginModalMode === "signup" ? "#111827" : "#6b7280",
                boxShadow: loginModalMode === "signup" ? "0 1px 3px rgba(0, 0, 0, 0.1)" : "none",
              }}
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Modal Scrollable Form Body */}
        <div style={{ overflowY: "auto", padding: "20px 24px 24px", flex: 1 }}>
          {error && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "8px",
                backgroundColor: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 16,
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* Form 1: Sign In */}
          {loginModalMode === "login" && (
            <form onSubmit={handleLoginSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Email vs 10-Digit Phone Sign-In Toggle (for both Buyers & Sellers) */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#6b7280" }}>
                  Sign in with:
                </span>
                <div style={{ display: "inline-flex", backgroundColor: "#f3f4f6", padding: 3, borderRadius: "8px", gap: 4 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("email");
                      setError("");
                    }}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      fontSize: 12,
                      fontWeight: loginMethod === "email" ? 700 : 500,
                      backgroundColor: loginMethod === "email" ? "#ffffff" : "transparent",
                      color: loginMethod === "email" ? "#111827" : "#6b7280",
                      boxShadow: loginMethod === "email" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    Email
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod("phone");
                      setError("");
                    }}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "6px",
                      fontSize: 12,
                      fontWeight: loginMethod === "phone" ? 700 : 500,
                      backgroundColor: loginMethod === "phone" ? "#ffffff" : "transparent",
                      color: loginMethod === "phone" ? "#111827" : "#6b7280",
                      boxShadow: loginMethod === "phone" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    Phone (+91)
                  </button>
                </div>
              </div>

              {loginMethod === "email" ? (
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                    <Mail size={14} color="#6b7280" />
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder={loginModalRole === "seller" ? "e.g. farmer@mandipulse.com" : "e.g. buyer@mandipulse.com"}
                    value={loginForm.email}
                    onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "10px",
                      fontSize: 14,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = "#166534";
                      e.currentTarget.style.boxShadow = "0 0 0 3px rgba(22, 101, 52, 0.15)";
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = "#d1d5db";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  />
                </div>
              ) : (
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151" }}>
                      <Phone size={14} color="#6b7280" />
                      <span>Phone Number (10 Digits)</span>
                    </label>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: loginForm.phone.length === 10 ? "#059669" : "#6b7280",
                      }}
                    >
                      {loginForm.phone.length}/10
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      border: "1px solid #d1d5db",
                      borderRadius: "10px",
                      overflow: "hidden",
                      backgroundColor: "#ffffff",
                    }}
                  >
                    <span
                      style={{
                        padding: "10px 12px",
                        backgroundColor: "#f3f4f6",
                        borderRight: "1px solid #d1d5db",
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: "#374151",
                        userSelect: "none",
                      }}
                    >
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[0-9]{10}"
                      required
                      placeholder={loginModalRole === "seller" ? "9820111111" : "9910011111"}
                      value={loginForm.phone}
                      onChange={(e) =>
                        setLoginForm((p) => ({ ...p, phone: sanitizePhoneDigits(e.target.value) }))
                      }
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        backgroundColor: "#ffffff",
                        border: "none",
                        fontSize: 14,
                        color: "#111827",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 6 }}>
                  <Lock size={14} color="#6b7280" />
                  <span>Password</span>
                </label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    backgroundColor: "#ffffff",
                    border: "1px solid #d1d5db",
                    borderRadius: "10px",
                    fontSize: 14,
                    color: "#111827",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = "#166534";
                    e.currentTarget.style.boxShadow = "0 0 0 3px rgba(22, 101, 52, 0.15)";
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = "#d1d5db";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  marginTop: 4,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "11px 18px",
                  borderRadius: "10px",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#ffffff",
                  backgroundColor: loginModalRole === "seller" ? "#166534" : "#0369a1",
                  border: "none",
                  cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: "0 2px 6px rgba(0, 0, 0, 0.15)",
                  transition: "all 150ms ease",
                }}
              >
                <span>{loading ? "Authenticating..." : `Sign In as ${loginModalRole === "seller" ? "Seller" : "Buyer"}`}</span>
                <ArrowRight size={16} />
              </button>

              {/* One-Click Demo Testing Credentials Box */}
              <div
                style={{
                  marginTop: 12,
                  padding: "14px 16px",
                  borderRadius: "12px",
                  backgroundColor: "#faf9f5",
                  border: "1px dashed #d1d5db",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                  <Sparkles size={15} color="#166534" />
                  <strong style={{ fontSize: 12.5, color: "#111827" }}>One-Click Demo Instant Access:</strong>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo("seller")}
                    disabled={loading}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      border: "1px solid #bbf7d0",
                      backgroundColor: "#ecfdf5",
                      color: "#166534",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    <Store size={14} />
                    <span>Demo Farmer (Ramesh)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickDemo("buyer")}
                    disabled={loading}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      border: "1px solid #bae6fd",
                      backgroundColor: "#f0f9ff",
                      color: "#0369a1",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    <ShoppingBag size={14} />
                    <span>Demo Buyer (Priya)</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Form 2: Create Account */}
          {loginModalMode === "signup" && (
            <form onSubmit={handleSignupSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                    <User size={13} color="#6b7280" />
                    <span>Full Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Sharma"
                    value={signupForm.name}
                    onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      fontSize: 13.5,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151" }}>
                      <Phone size={13} color="#6b7280" />
                      <span>Phone Number *</span>
                    </label>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: signupForm.phone.length === 10 ? "#059669" : "#6b7280",
                      }}
                    >
                      {signupForm.phone.length}/10
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      overflow: "hidden",
                      backgroundColor: "#ffffff",
                    }}
                  >
                    <span
                      style={{
                        padding: "9px 9px",
                        backgroundColor: "#f3f4f6",
                        borderRight: "1px solid #d1d5db",
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: "#374151",
                        userSelect: "none",
                      }}
                    >
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[0-9]{10}"
                      required
                      placeholder="10 digits"
                      value={signupForm.phone}
                      onChange={(e) =>
                        setSignupForm((p) => ({ ...p, phone: sanitizePhoneDigits(e.target.value) }))
                      }
                      style={{
                        width: "100%",
                        padding: "9px 10px",
                        backgroundColor: "#ffffff",
                        border: "none",
                        fontSize: 13.5,
                        color: "#111827",
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                  <Mail size={13} color="#6b7280" />
                  <span>Email Address *</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="ramesh@myfarm.com"
                  value={signupForm.email}
                  onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    backgroundColor: "#ffffff",
                    border: "1px solid #d1d5db",
                    borderRadius: "8px",
                    fontSize: 13.5,
                    color: "#111827",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                    <Building size={13} color="#6b7280" />
                    <span>{loginModalRole === "seller" ? "Farm / Supplier Name" : "Business / Kitchen"}</span>
                  </label>
                  <input
                    type="text"
                    placeholder={loginModalRole === "seller" ? "Nashik Green Orchards" : "Fresh Kitchen Co."}
                    value={signupForm.company_name}
                    onChange={(e) => setSignupForm((p) => ({ ...p, company_name: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      fontSize: 13.5,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                    <MapPin size={13} color="#6b7280" />
                    <span>Location</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Nashik, MH"
                    value={signupForm.location}
                    onChange={(e) => setSignupForm((p) => ({ ...p, location: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      fontSize: 13.5,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                    <Lock size={13} color="#6b7280" />
                    <span>Password *</span>
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Min 6 characters"
                    value={signupForm.password}
                    onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      fontSize: 13.5,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#374151", marginBottom: 5 }}>
                    <Lock size={13} color="#6b7280" />
                    <span>Confirm *</span>
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Confirm password"
                    value={signupForm.confirmPassword}
                    onChange={(e) => setSignupForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      backgroundColor: "#ffffff",
                      border: "1px solid #d1d5db",
                      borderRadius: "8px",
                      fontSize: 13.5,
                      color: "#111827",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  marginTop: 6,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  padding: "11px 18px",
                  borderRadius: "10px",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#ffffff",
                  backgroundColor: loginModalRole === "seller" ? "#166534" : "#0369a1",
                  border: "none",
                  cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: "0 2px 6px rgba(0, 0, 0, 0.15)",
                  transition: "all 150ms ease",
                }}
              >
                <span>{loading ? "Registering..." : `Complete ${loginModalRole === "seller" ? "Farmer" : "Buyer"} Registration`}</span>
                <CheckCircle2 size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
