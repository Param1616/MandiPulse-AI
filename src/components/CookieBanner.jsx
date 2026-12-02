import { useState, useEffect } from "react";
import { Cookie, Check } from "lucide-react";

export default function CookieBanner({ onOpenPolicy }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("mandipulse_cookies_consent");
    if (!consent) {
      // Show banner after brief delay
      const timer = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAcceptAll = () => {
    localStorage.setItem("mandipulse_cookies_consent", "all");
    setVisible(false);
  };

  const handleEssentialOnly = () => {
    localStorage.setItem("mandipulse_cookies_consent", "essential");
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="cookie-banner">
      <div style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: "rgba(16, 185, 129, 0.2)",
            color: "#34d399",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Cookie size={22} />
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: 15, color: "#ffffff", marginBottom: 4 }}>
            MandiPulse AI — Cookie & Privacy Preferences
          </div>
          <p style={{ fontSize: 13, color: "#cbd5e1", margin: 0, lineHeight: 1.5, maxWidth: 600 }}>
            We utilize essential local storage cookies to keep your farmer/buyer authentication secure and isolate your private trade records. No agricultural pricing data is shared with unauthorized third parties.
          </p>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          onClick={onOpenPolicy}
          style={{
            fontSize: 13,
            color: "#94a3b8",
            textDecoration: "underline",
            padding: "8px 12px",
            background: "none",
            border: "none",
            cursor: "pointer",
          }}
        >
          Cookie Policy
        </button>

        <button
          onClick={handleEssentialOnly}
          style={{
            padding: "8px 16px",
            background: "rgba(255, 255, 255, 0.1)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            borderRadius: "var(--r-md)",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Essential Only
        </button>

        <button
          onClick={handleAcceptAll}
          className="btn-primary"
          style={{ padding: "8px 18px", fontSize: 13 }}
        >
          <Check size={15} />
          <span>Accept All</span>
        </button>
      </div>
    </div>
  );
}
