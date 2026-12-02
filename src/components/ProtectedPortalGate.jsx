import { useAuth } from "../context/AuthContext";
import {
  ShieldAlert,
  ArrowRight,
  Lock,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";

export default function ProtectedPortalGate({ targetPortal = "seller", onGoHome }) {
  const { openLogin } = useAuth();
  const isSeller = targetPortal === "seller";

  return (
    <div style={{ maxWidth: 840, margin: "40px auto", padding: "0 16px" }}>
      <div
        style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-2xl)",
          padding: "48px 36px",
          textAlign: "center",
          boxShadow: "var(--shadow-elevated)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Top Accent Gradient Line */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 5,
            background: isSeller
              ? "linear-gradient(90deg, #064e3b 0%, #10b981 100%)"
              : "linear-gradient(90deg, #1e3a8a 0%, #3b82f6 100%)",
          }}
        />

        {/* Lock & Shield Icon Header */}
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: "50%",
            background: isSeller ? "#ecfdf5" : "#eff6ff",
            color: isSeller ? "#059669" : "#2563eb",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 20px",
            border: `2px solid ${isSeller ? "#a7f3d0" : "#bfdbfe"}`,
            boxShadow: isSeller ? "0 0 20px rgba(16, 185, 129, 0.2)" : "0 0 20px rgba(59, 130, 246, 0.2)",
          }}
        >
          <Lock size={32} />
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 14px",
            background: isSeller ? "#ecfdf5" : "#eff6ff",
            color: isSeller ? "#065f46" : "#1e40af",
            borderRadius: "var(--r-full)",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.04em",
            marginBottom: 16,
            border: `1px solid ${isSeller ? "#a7f3d0" : "#bfdbfe"}`,
          }}
        >
          <ShieldAlert size={14} />
          AUTHENTICATION REQUIRED · ENCRYPTED LOCAL PORTAL
        </div>

        <h1
          style={{
            fontSize: "clamp(24px, 3.2vw, 34px)",
            fontWeight: 800,
            color: "var(--primary-deep)",
            lineHeight: 1.25,
            marginBottom: 12,
          }}
        >
          {isSeller ? "Farmer & Supplier Portal Access" : "Commercial Buyer Portal Access"}
        </h1>

        <p
          style={{
            fontSize: 15.5,
            color: "var(--text-secondary)",
            maxWidth: 620,
            margin: "0 auto 36px",
            lineHeight: 1.6,
          }}
        >
          {isSeller
            ? "Sign in or register your verified Farmer account to list agricultural surplus lots, configure protected reserve price floors, and review autonomous AI buyer negotiations."
            : "Sign in or register your Commercial Buyer account to access live farm surplus auctions, set automated procurement rules, and execute instant cold-chain orders."}
        </p>

        {/* Feature Highlights */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 16,
            textAlign: "left",
            marginBottom: 36,
          }}
        >
          <div
            style={{
              padding: "16px 18px",
              background: "#fafaf9",
              borderRadius: "var(--r-lg)",
              border: "1px solid var(--border)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4, fontSize: 13.5 }}>
              <CheckCircle2 size={16} color="var(--primary)" />
              <span>Isolated Local Store</span>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: 0, lineHeight: 1.4 }}>
              Your pricing floors and order records are privately stored on your device with cryptographic protection.
            </p>
          </div>

          <div
            style={{
              padding: "16px 18px",
              background: "#fafaf9",
              borderRadius: "var(--r-lg)",
              border: "1px solid var(--border)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4, fontSize: 13.5 }}>
              <CheckCircle2 size={16} color="var(--primary)" />
              <span>Autonomous AI Agents</span>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: 0, lineHeight: 1.4 }}>
              Real-time multi-agent negotiation matrix respecting price ceilings and freshness expiration deadlines.
            </p>
          </div>

          <div
            style={{
              padding: "16px 18px",
              background: "#fafaf9",
              borderRadius: "var(--r-lg)",
              border: "1px solid var(--border)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4, fontSize: 13.5 }}>
              <CheckCircle2 size={16} color="var(--primary)" />
              <span>n8n Webhook Triggers</span>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-secondary)", margin: 0, lineHeight: 1.4 }}>
              Autonomous surplus matching and route recovery pipelines powered by LangChain and GPT-4o-mini.
            </p>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            flexWrap: "wrap",
            marginBottom: 28,
          }}
        >
          <button
            className={isSeller ? "btn-primary" : "btn-ai"}
            style={{ padding: "12px 28px", fontSize: 15 }}
            onClick={() => openLogin("login", targetPortal)}
          >
            <span>Sign In to {isSeller ? "Seller Portal" : "Buyer Portal"}</span>
            <ArrowRight size={17} />
          </button>

          <button
            className="btn-secondary"
            style={{ padding: "12px 24px", fontSize: 15 }}
            onClick={() => openLogin("signup", targetPortal)}
          >
            Create New {isSeller ? "Farmer" : "Buyer"} Account
          </button>
        </div>

        {/* One-Click Demo Access */}
        <div
          style={{
            padding: "12px 18px",
            background: "#fafaf9",
            borderRadius: "var(--r-md)",
            border: "1px dashed var(--border)",
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            fontSize: 13,
            color: "var(--text-secondary)",
            flexWrap: "wrap",
            justifyContent: "center",
            marginBottom: 24,
          }}
        >
          <span style={{ fontWeight: 600, color: "var(--primary-deep)", display: "flex", alignItems: "center", gap: 6 }}>
            <Sparkles size={14} color="var(--harvest-gold)" />
            Instant Sandbox Testing:
          </span>
          <button
            onClick={() => openLogin("demo", isSeller ? "seller" : "buyer")}
            style={{
              padding: "5px 14px",
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-sm)",
              fontWeight: 700,
              color: isSeller ? "var(--primary)" : "#1d4ed8",
              cursor: "pointer",
            }}
          >
            {isSeller ? "🌾 Load Demo Farmer (Ramesh)" : "🛒 Load Demo Buyer (Priya)"}
          </button>
        </div>

        {/* Return to Home */}
        <div>
          <button
            onClick={onGoHome}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "var(--text-subtle)",
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            <ArrowLeft size={15} />
            <span>Return to Public Homepage & Live Market Pulse</span>
          </button>
        </div>
      </div>
    </div>
  );
}
