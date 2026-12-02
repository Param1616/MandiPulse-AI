import { useState } from "react";
import { ToastProvider, useToast } from "./components/Toast";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ErrorBoundary from "./components/ErrorBoundary";
import LoginModal from "./components/LoginModal";
import LandingPage from "./pages/LandingPage";
import SellerDashboard from "./pages/SellerDashboard";
import BuyerDashboard from "./pages/BuyerDashboard";
import N8nAutomationHub from "./components/N8nAutomationHub";
import ProtectedPortalGate from "./components/ProtectedPortalGate";
import Footer from "./components/Footer";
import LegalModals from "./components/LegalModals";
import CookieBanner from "./components/CookieBanner";
import {
  Leaf,
  Store,
  ShoppingBag,
  Globe2,
  Bell,
  LogOut,
  User,
  ArrowRightLeft,
  X,
  Workflow,
  Lock,
} from "lucide-react";

function AppContent() {
  const [page, setPage] = useState("landing");
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [activeLegalModal, setActiveLegalModal] = useState(null);

  const {
    user,
    role,
    isAuthenticated,
    sellerUser,
    buyerUser,
    openLogin,
    logout,
    notifications,
  } = useAuth();
  const toast = useToast();

  const handleNavigate = (targetPage) => {
    if (targetPage === "seller") {
      if (!isAuthenticated) {
        toast("Sign in required: Please authenticate to access the Farmer / Seller Portal.", "info");
        openLogin("login", "seller");
        setPage("seller"); // Gatekeeper will guard this view
        return;
      }
      if (role !== "seller") {
        toast("Seller Portal requires a Farmer/Supplier account. Switch profile to continue.", "info");
        openLogin("login", "seller");
        return;
      }
    } else if (targetPage === "buyer") {
      if (!isAuthenticated) {
        toast("Sign in required: Please authenticate to access the Commercial Buyer Portal.", "info");
        openLogin("login", "buyer");
        setPage("buyer"); // Gatekeeper will guard this view
        return;
      }
      if (role !== "buyer") {
        toast("Buyer Portal requires a Commercial Buyer account. Switch profile to continue.", "info");
        openLogin("login", "buyer");
        return;
      }
    }
    setPage(targetPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  let activeEntityLabel = "Sign In";
  if (user) {
    if (role === "seller") {
      activeEntityLabel = sellerUser ? `🌾 ${sellerUser.name}` : `🌾 ${user.name}`;
    } else if (role === "buyer") {
      activeEntityLabel = buyerUser ? `🛒 ${buyerUser.name}` : `🛒 ${user.name}`;
    } else {
      activeEntityLabel = user.name || "User";
    }
  }

  const unreadNotifs = (notifications || []).filter((n) => !n.is_read);

  // Dynamic Navigation Items based on Authentication
  const navItems = [
    { id: "landing", label: "Home", icon: Globe2 },
    {
      id: "seller",
      label: "Seller Portal",
      icon: Store,
      badge: isAuthenticated && role === "seller" ? "Farm Verified" : "Sign In",
      locked: !isAuthenticated,
    },
    {
      id: "buyer",
      label: "Buyer Portal",
      icon: ShoppingBag,
      badge: isAuthenticated && role === "buyer" ? "Buyer Verified" : "Sign In",
      locked: !isAuthenticated,
    },
    { id: "n8n", label: "n8n Automation", icon: Workflow, badge: "AI Agent" },
  ];

  return (
    <>
      <LoginModal
        onLoginSuccess={(targetRole) => {
          setPage(targetRole);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <LegalModals
        activeModal={activeLegalModal}
        onClose={() => setActiveLegalModal(null)}
        onSelectModal={(m) => setActiveLegalModal(m)}
      />

      <CookieBanner onOpenPolicy={() => setActiveLegalModal("cookies")} />

      <div className="app-container">
        {/* ── Top Navigation Bar ── */}
        <header className="top-navbar">
          {/* Brand Logo */}
          <div className="brand-wrapper" onClick={() => setPage("landing")}>
            <div className="brand-logo-mark">
              <Leaf size={22} />
            </div>
            <div>
              <div className="brand-name">
                <span>MandiPulse</span>
                <span className="brand-ai-chip">AI 2.0</span>
              </div>
              <div className="brand-tagline">Move Surplus · Recover Value</div>
            </div>
          </div>

          {/* Center Navigation Tabs */}
          <nav className="nav-links-cluster">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  className={`nav-item-btn ${isActive ? "active" : ""}`}
                  onClick={() => handleNavigate(item.id)}
                  title={item.locked ? "Sign in required to access this portal" : item.label}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                  {item.locked && !isActive && <Lock size={12} color="#94a3b8" />}
                  {item.badge && (
                    <span
                      className={`nav-badge-pill ${
                        item.id === "seller" ? "sell" : item.id === "buyer" ? "buy" : "n8n"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster */}
          <div className="nav-right-cluster">
            {isAuthenticated ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {/* Profile Badge / Switcher */}
                <div
                  className="user-profile-badge"
                  onClick={() => openLogin("login", role === "seller" ? "buyer" : "seller")}
                  title="Click to switch profile or accounts"
                >
                  <User size={15} color="var(--primary)" />
                  <span>{activeEntityLabel}</span>
                  <ArrowRightLeft size={13} color="var(--text-subtle)" />
                </div>

                {/* Logout Button */}
                <button
                  className="btn-icon"
                  title="Logout"
                  onClick={() => {
                    logout();
                    setPage("landing");
                    toast("Logged out. Your local records remain encrypted on this device.", "info");
                  }}
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  className="btn-secondary"
                  style={{ padding: "8px 16px", fontSize: 13 }}
                  onClick={() => openLogin("login", "seller")}
                >
                  Sign In
                </button>
                <button
                  className="btn-primary"
                  style={{ padding: "8px 16px", fontSize: 13 }}
                  onClick={() => openLogin("signup", "seller")}
                >
                  Register
                </button>
              </div>
            )}

            {/* Notifications Dropdown */}
            <div style={{ position: "relative" }}>
              <button
                className="btn-icon"
                title="Notifications"
                onClick={() => setShowNotifMenu(!showNotifMenu)}
              >
                <Bell size={18} />
                {unreadNotifs.length > 0 && <span className="notif-unread-dot" />}
              </button>

              {showNotifMenu && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    right: 0,
                    width: 380,
                    background: "#ffffff",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--r-xl)",
                    boxShadow: "var(--shadow-elevated)",
                    zIndex: 100,
                    overflow: "hidden",
                    animation: "fadeInOverlay 0.15s ease-out",
                  }}
                >
                  <div
                    style={{
                      padding: "16px 20px",
                      borderBottom: "1px solid var(--border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "#faf9f5",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Bell size={17} color="var(--primary)" />
                      <strong style={{ fontSize: 14.5, color: "var(--primary-deep)" }}>
                        Notifications & Alerts
                      </strong>
                      {unreadNotifs.length > 0 && (
                        <span className="badge-clean badge-fresh" style={{ fontSize: 11 }}>
                          {unreadNotifs.length} new
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setShowNotifMenu(false)}
                      style={{ color: "var(--text-subtle)", padding: 4 }}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div style={{ maxHeight: 360, overflowY: "auto", padding: "8px 0" }}>
                    {!notifications || notifications.length === 0 ? (
                      <div
                        style={{
                          padding: "36px 20px",
                          textAlign: "center",
                          color: "var(--text-subtle)",
                          fontSize: 13.5,
                        }}
                      >
                        No notifications yet. Activity will appear here.
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((notif) => (
                        <div
                          key={notif.id}
                          style={{
                            padding: "14px 20px",
                            borderBottom: "1px solid #f3f4f6",
                            background: notif.is_read ? "#ffffff" : "#f7fdf9",
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 13.5,
                              color: "var(--primary-deep)",
                              marginBottom: 4,
                            }}
                          >
                            {notif.title}
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--text-secondary)",
                              lineHeight: 1.45,
                            }}
                          >
                            {notif.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ── Main View Area with Gatekeeper Protection ── */}
        <main className="main-view-wrapper">
          <ErrorBoundary onGoHome={() => setPage("landing")}>
            {page === "landing" && (
              <LandingPage
                onNavigate={(p) => handleNavigate(p)}
                onOpenN8nHub={() => setPage("n8n")}
              />
            )}

            {page === "n8n" && <N8nAutomationHub />}

            {page === "seller" &&
              (!isAuthenticated || role !== "seller" ? (
                <ProtectedPortalGate
                  targetPortal="seller"
                  onGoHome={() => setPage("landing")}
                />
              ) : (
                <SellerDashboard />
              ))}

            {page === "buyer" &&
              (!isAuthenticated || role !== "buyer" ? (
                <ProtectedPortalGate
                  targetPortal="buyer"
                  onGoHome={() => setPage("landing")}
                />
              ) : (
                <BuyerDashboard />
              ))}
          </ErrorBoundary>
        </main>

        {/* ── Comprehensive Modern Footer ── */}
        <Footer
          onNavigate={(p) => handleNavigate(p)}
          onOpenLegal={(m) => setActiveLegalModal(m)}
          onOpenN8nHub={() => setPage("n8n")}
        />
      </div>
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
