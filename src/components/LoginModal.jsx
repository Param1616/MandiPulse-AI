import { useState } from "react";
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

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Sign In state
  const [loginForm, setLoginForm] = useState({
    email: "",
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

  if (!showLoginModal) return null;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!loginForm.email || !loginForm.password) {
      setError("Please provide both email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await login(loginForm.email, loginForm.password);
      toast(`Welcome back, ${res.user.name}!`, "success");
      if (onLoginSuccess) onLoginSuccess(res.user.role);
    } catch (err) {
      setError(err.message || "Invalid credentials. Please verify your email and password.");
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
        phone: signupForm.phone,
        company_name: signupForm.company_name,
        location: signupForm.location,
        role: loginModalRole,
        password: signupForm.password,
      });
      toast(`Account created! Logged in as ${res.user.name} (${res.user.role.toUpperCase()})`, "success");
      if (onLoginSuccess) onLoginSuccess(res.user.role);
    } catch (err) {
      setError(err.message || "Registration failed. Email may already be in use.");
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

  return (
    <div className="modal-backdrop" onClick={closeLogin}>
      <div
        className="modal-box glass-card"
        style={{
          maxWidth: 520,
          width: "95%",
          padding: 0,
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.22)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="card-header"
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--border-subtle)",
            background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(240,246,242,0.8) 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "var(--r-sm)",
                background: loginModalRole === "seller" ? "var(--lite-green-dim)" : "var(--burgundy-dim)",
                color: loginModalRole === "seller" ? "var(--lite-green)" : "var(--burgundy)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {loginModalRole === "seller" ? <Store size={20} /> : <ShoppingBag size={20} />}
            </div>
            <div>
              <h2 style={{ fontSize: 18, margin: 0, color: "var(--cream)", fontWeight: 700 }}>
                {loginModalMode === "signup"
                  ? `Register as a ${loginModalRole === "seller" ? "Seller / Farmer" : "Commercial Buyer"}`
                  : `Sign In to MandiPulse AI`}
              </h2>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                {loginModalRole === "seller"
                  ? "Sell farm surplus, set price floors & manage bidding"
                  : "Procure verified fresh surplus & participate in live bidding"}
              </p>
            </div>
          </div>
          <button className="btn-ghost" style={{ padding: 6, borderRadius: "50%" }} onClick={closeLogin}>
            <X size={18} />
          </button>
        </div>

        {/* Role & Mode Switcher */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            borderBottom: "1px solid var(--border-subtle)",
            background: "rgba(240, 234, 224, 0.4)",
          }}
        >
          {/* Target Role Selector */}
          <div style={{ display: "flex", padding: "8px 16px 4px 16px", gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${loginModalRole === "seller" ? "btn-primary" : "btn-ghost"}`}
              style={{
                flex: 1,
                borderRadius: 20,
                fontSize: 12,
                background: loginModalRole === "seller" ? "var(--lite-green)" : undefined,
                borderColor: loginModalRole === "seller" ? "var(--lite-green-border)" : undefined,
              }}
              onClick={() => setLoginModalRole("seller")}
            >
              <Store size={14} />
              <span>Seller / Farmer</span>
            </button>
            <button
              type="button"
              className={`btn btn-sm ${loginModalRole === "buyer" ? "btn-primary" : "btn-ghost"}`}
              style={{
                flex: 1,
                borderRadius: 20,
                fontSize: 12,
                background: loginModalRole === "buyer" ? "var(--burgundy)" : undefined,
              }}
              onClick={() => setLoginModalRole("buyer")}
            >
              <ShoppingBag size={14} />
              <span>Wholesale Buyer / Kitchen</span>
            </button>
          </div>

          {/* Mode Switcher Tabs */}
          <div style={{ display: "flex", padding: "4px 16px 8px 16px", gap: 6 }}>
            <button
              type="button"
              className={`btn btn-sm ${loginModalMode === "login" ? "btn-primary" : "btn-ghost"}`}
              style={{ flex: 1, borderRadius: 8, fontSize: 12 }}
              onClick={() => {
                setLoginModalMode("login");
                setError("");
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn btn-sm ${loginModalMode === "signup" ? "btn-primary" : "btn-ghost"}`}
              style={{ flex: 1, borderRadius: 8, fontSize: 12 }}
              onClick={() => {
                setLoginModalMode("signup");
                setError("");
              }}
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="card-body" style={{ maxHeight: "68vh", overflowY: "auto", padding: 24 }}>
          {error && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "var(--r-sm)",
                background: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                color: "#b91c1c",
                fontSize: 12.5,
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 16,
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Mode 1: Sign In Form */}
          {loginModalMode === "login" && (
            <form onSubmit={handleLoginSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Mail size={13} />
                  <span>Email Address</span>
                </label>
                <input
                  type="email"
                  required
                  className="input"
                  placeholder="e.g. farmer@mandipulse.com"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>

              <div>
                <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Lock size={13} />
                  <span>Password</span>
                </label>
                <input
                  type="password"
                  required
                  className="input"
                  placeholder="••••••••"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{
                  marginTop: 6,
                  padding: "11px 18px",
                  fontSize: 14,
                  background: loginModalRole === "seller" ? "var(--lite-green)" : "var(--burgundy)",
                  borderColor: loginModalRole === "seller" ? "var(--lite-green-border)" : undefined,
                }}
              >
                {loading ? "Authenticating..." : `Sign In as ${loginModalRole === "seller" ? "Seller" : "Buyer"}`}
                <ArrowRight size={15} />
              </button>

              {/* 1-Click Demo Accounts Box */}
              <div
                style={{
                  marginTop: 14,
                  padding: "14px 16px",
                  borderRadius: "var(--r-md)",
                  background: "rgba(240, 234, 224, 0.4)",
                  border: "1px dashed var(--border)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <Sparkles size={14} style={{ color: "var(--lite-green)" }} />
                  <strong style={{ fontSize: 12, color: "var(--cream)" }}>One-Click Demo Testing Credentials:</strong>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{
                      flex: 1,
                      fontSize: 11.5,
                      border: "1px solid var(--lite-green-border)",
                      background: "var(--lite-green-dim)",
                      color: "var(--lite-green)",
                      padding: "6px 10px",
                    }}
                    onClick={() => handleQuickDemo("seller")}
                    disabled={loading}
                  >
                    <Store size={13} />
                    <span>Demo Seller (Farmer Ramesh)</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    style={{
                      flex: 1,
                      fontSize: 11.5,
                      border: "1px solid rgba(139, 38, 53, 0.3)",
                      background: "var(--burgundy-dim)",
                      color: "var(--burgundy)",
                      padding: "6px 10px",
                    }}
                    onClick={() => handleQuickDemo("buyer")}
                    disabled={loading}
                  >
                    <ShoppingBag size={13} />
                    <span>Demo Buyer (Retailer Priya)</span>
                  </button>
                </div>
                <p style={{ margin: "6px 0 0 0", fontSize: 11, color: "var(--text-subtle)", textAlign: "center" }}>
                  Password: <code>Password123!</code>
                </p>
              </div>
            </form>
          )}

          {/* Mode 2: Create Account Form */}
          {loginModalMode === "signup" && (
            <form onSubmit={handleSignupSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <User size={13} />
                    <span>Full Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="e.g. Ramesh Sharma"
                    value={signupForm.name}
                    onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Phone size={13} />
                    <span>Phone Number</span>
                  </label>
                  <input
                    type="tel"
                    className="input"
                    placeholder="+91-98201-XXXXX"
                    value={signupForm.phone}
                    onChange={(e) => setSignupForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Mail size={13} />
                  <span>Email Address *</span>
                </label>
                <input
                  type="email"
                  required
                  className="input"
                  placeholder="ramesh@myfarm.com"
                  value={signupForm.email}
                  onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 10 }}>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Building size={13} />
                    <span>{loginModalRole === "seller" ? "Farm / Supplier Name" : "Business / Kitchen Name"}</span>
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder={loginModalRole === "seller" ? "e.g. Nashik Green Orchards" : "e.g. Fresh Catering Co."}
                    value={signupForm.company_name}
                    onChange={(e) => setSignupForm((p) => ({ ...p, company_name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <MapPin size={13} />
                    <span>Location</span>
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Nashik, MH"
                    value={signupForm.location}
                    onChange={(e) => setSignupForm((p) => ({ ...p, location: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Lock size={13} />
                    <span>Password *</span>
                  </label>
                  <input
                    type="password"
                    required
                    className="input"
                    placeholder="Min 6 characters"
                    value={signupForm.password}
                    onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <Lock size={13} />
                    <span>Confirm Password *</span>
                  </label>
                  <input
                    type="password"
                    required
                    className="input"
                    placeholder="Confirm password"
                    value={signupForm.confirmPassword}
                    onChange={(e) => setSignupForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{
                  marginTop: 8,
                  padding: "11px 18px",
                  fontSize: 14,
                  background: loginModalRole === "seller" ? "var(--lite-green)" : "var(--burgundy)",
                  borderColor: loginModalRole === "seller" ? "var(--lite-green-border)" : undefined,
                }}
              >
                {loading ? "Registering Account..." : `Complete ${loginModalRole === "seller" ? "Farmer" : "Buyer"} Registration`}
                <CheckCircle2 size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
