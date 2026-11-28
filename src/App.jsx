import { useState } from "react";
import { ToastProvider, useToast } from "./components/Toast";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ErrorBoundary from "./components/ErrorBoundary";
import LoginModal from "./components/LoginModal";
import LandingPage from "./pages/LandingPage";
import SellerDashboard from "./pages/SellerDashboard";
import BuyerDashboard from "./pages/BuyerDashboard";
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
} from "lucide-react";

const NAV_ITEMS = [
  { id: "landing", label: "Home", icon: Globe2 },
  { id: "seller", label: "Seller Portal", icon: Store, badge: "Sell" },
  { id: "buyer", label: "Buyer Portal", icon: ShoppingBag, badge: "Buy" },
];

const PAGES = {
  landing: LandingPage,
  seller: SellerDashboard,
  buyer: BuyerDashboard,
};

function AppContent() {
  const [page, setPage] = useState("landing");
  const [showNotifMenu, setShowNotifMenu] = useState(false);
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

  const Page = PAGES[page] ?? LandingPage;

  const handleNavigate = (targetPage) => {
    if (targetPage === "seller") {
      if (isAuthenticated && role === "buyer") {
        toast("Seller Portal requires a Farmer/Supplier account. Switch profile to continue.", "info");
        openLogin("login", "seller");
        return;
      }
      if (!sellerUser && !isAuthenticated) {
        openLogin("login", "seller");
        return;
      }
    } else if (targetPage === "buyer") {
      if (isAuthenticated && role === "seller") {
        toast("Buyer Portal requires a Commercial Buyer account. Switch profile to continue.", "info");
        openLogin("login", "buyer");
        return;
      }
      if (!buyerUser && !isAuthenticated) {
        openLogin("login", "buyer");
        return;
      }
    }
    setPage(targetPage);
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

  const unreadNotifs = notifications.filter((n) => !n.is_read);

  return (
    <>
      <LoginModal onLoginSuccess={(targetRole) => setPage(targetRole)} />

      <div className="app-container">
        {/* ── Top Navigation Bar ── */}
        <header className="top-navbar">
          {/* Brand Logo */}
          <div className="brand-wrapper" onClick={() => setPage("landing")}>
            <div className="brand-logo-mark">
              <Leaf size={22} />
            </div>
            <div>
              <div className="brand-name">MandiPulse AI</div>
              <div className="brand-tagline">Move Surplus · Recover Value</div>
            </div>
          </div>

          {/* Center: 3 Primary Nav Tabs */}
          <nav className="nav-links-cluster">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-${item.id}`}
                  className={`nav-item-btn ${isActive ? "active" : ""}`}
                  onClick={() => handleNavigate(item.id)}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className={`nav-badge-pill ${item.badge.toLowerCase()}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action Cluster */}
          <div className="nav-right-cluster">
            {/* Account Profile / Login Button */}
            {isAuthenticated ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  className="user-profile-badge"
                  onClick={() => openLogin("login", role === "seller" ? "buyer" : "seller")}
                  title="Click to switch account"
                >
                  <User size={15} color="var(--primary)" />
                  <span>{activeEntityLabel}</span>
                  <ArrowRightLeft size={13} color="var(--text-subtle)" />
                </div>

                <button
                  className="btn-icon"
                  title="Logout"
                  onClick={() => {
                    logout();
                    setPage("landing");
                    toast("Logged out successfully.", "info");
                  }}
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <button
                className="btn-primary"
                style={{ padding: "8px 16px", fontSize: 13 }}
                onClick={() => openLogin("login", "seller")}
              >
                Sign In
              </button>
            )}

            {/* Notifications Button */}
            <div style={{ position: "relative" }}>
              <button
                className="btn-icon"
                title="Notifications"
                onClick={() => setShowNotifMenu(!showNotifMenu)}
              >
                <Bell size={18} />
                {unreadNotifs.length > 0 && <span className="notif-unread-dot" />}
              </button>

              {/* Notifications Dropdown Drawer */}
              {showNotifMenu && (
                <div
                  style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    right: 0,
                    width: 360,
                    background: "#ffffff",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--r-lg)",
                    boxShadow: "var(--shadow-elevated)",
                    zIndex: 100,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: "14px 18px",
                      borderBottom: "1px solid var(--border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      background: "#faf9f5",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Bell size={16} color="var(--primary)" />
                      <strong style={{ fontSize: 14 }}>Notifications</strong>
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

                  <div style={{ maxHeight: 340, overflowY: "auto", padding: "8px 0" }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: "28px 20px", textAlign: "center", color: "var(--text-subtle)", fontSize: 13 }}>
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((notif) => (
                        <div
                          key={notif.id}
                          style={{
                            padding: "12px 18px",
                            borderBottom: "1px solid #f3f4f6",
                            background: notif.is_read ? "#ffffff" : "#f7fdf9",
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: 13, color: "var(--primary-deep)", marginBottom: 3 }}>
                            {notif.title}
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.4 }}>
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

        {/* ── Main View Area ── */}
        <main className="main-view-wrapper">
          <ErrorBoundary onGoHome={() => setPage("landing")}>
            <Page onNavigate={(p) => handleNavigate(p)} />
          </ErrorBoundary>
        </main>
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
