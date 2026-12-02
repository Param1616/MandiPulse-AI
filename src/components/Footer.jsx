import { Leaf, ShieldCheck, Heart, Workflow } from "lucide-react";

export default function Footer({ onNavigate, onOpenLegal, onOpenN8nHub }) {
  return (
    <footer
      style={{
        background: "#06120e",
        color: "#cbd5e1",
        borderTop: "1px solid rgba(16, 185, 129, 0.2)",
        padding: "60px 36px 36px",
        marginTop: "auto",
        width: "100%",
      }}
    >
      <div style={{ maxWidth: 1240, margin: "0 auto" }}>
        {/* Top Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 40,
            marginBottom: 48,
          }}
        >
          {/* Brand Column */}
          <div style={{ maxWidth: 320 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                cursor: "pointer",
                marginBottom: 16,
              }}
              onClick={() => onNavigate("landing")}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "var(--r-md)",
                  background: "linear-gradient(135deg, #059669 0%, #10b981 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff",
                  boxShadow: "0 2px 8px rgba(16, 185, 129, 0.35)",
                }}
              >
                <Leaf size={20} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.02em" }}>
                MandiPulse AI
              </div>
            </div>

            <p style={{ fontSize: 13.5, color: "#94a3b8", lineHeight: 1.6, marginBottom: 20 }}>
              India&apos;s autonomous agentic agricultural marketplace balancing farm surplus and commercial demand in real-time. Slashing post-harvest food loss through multi-agent consensus.
            </p>

            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 12px",
                background: "rgba(16, 185, 129, 0.12)",
                border: "1px solid rgba(16, 185, 129, 0.25)",
                borderRadius: "var(--r-full)",
                fontSize: 12,
                color: "#6ee7b7",
                fontWeight: 600,
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", display: "inline-block" }} />
              <span>All Systems & n8n Webhooks Operational</span>
            </div>
          </div>

          {/* Column 1: Trading Portals */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#ffffff", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 18 }}>
              Trading Portals
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5 }}>
              <li>
                <button
                  onClick={() => onNavigate("seller")}
                  style={{ color: "#cbd5e1", textAlign: "left", transition: "color var(--t-fast)" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  🌾 Farmer & Producer Portal
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate("buyer")}
                  style={{ color: "#cbd5e1", textAlign: "left", transition: "color var(--t-fast)" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  🛒 Commercial Buyer Portal
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate("landing")}
                  style={{ color: "#cbd5e1", textAlign: "left", transition: "color var(--t-fast)" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  📊 Live Mandi Pulse Ticker
                </button>
              </li>
              <li>
                <span style={{ color: "#64748b" }}>⚡ One-Click Instant Buy</span>
              </li>
              <li>
                <span style={{ color: "#64748b" }}>📦 Proportional Batch Splitting</span>
              </li>
            </ul>
          </div>

          {/* Column 2: AI & n8n Automation */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#ffffff", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 18 }}>
              Autonomous Agents
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5 }}>
              <li>
                <button
                  onClick={onOpenN8nHub}
                  style={{ color: "#a7f3d0", fontWeight: 600, textAlign: "left", display: "flex", alignItems: "center", gap: 6 }}
                >
                  <Workflow size={14} />
                  <span>n8n Automation Console</span>
                </button>
              </li>
              <li>
                <span style={{ color: "#cbd5e1" }}>Surplus Matching Agent (Agent 1)</span>
              </li>
              <li>
                <span style={{ color: "#cbd5e1" }}>Disruption Recovery Agent (Agent 2)</span>
              </li>
              <li>
                <span style={{ color: "#cbd5e1" }}>Intelligent Bidding Agent (Agent 3)</span>
              </li>
              <li>
                <span style={{ color: "#cbd5e1" }}>Dynamic Freshness Decay Curves</span>
              </li>
              <li>
                <span style={{ color: "#cbd5e1" }}>Cold-Chain Reefer Routing</span>
              </li>
            </ul>
          </div>

          {/* Column 3: Legal, Privacy & Compliance */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#ffffff", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 18 }}>
              Legal & Compliance
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12, fontSize: 13.5 }}>
              <li>
                <button
                  onClick={() => onOpenLegal("privacy")}
                  style={{ color: "#cbd5e1", textAlign: "left" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  🛡️ Agricultural Privacy Policy
                </button>
              </li>
              <li>
                <button
                  onClick={() => onOpenLegal("terms")}
                  style={{ color: "#cbd5e1", textAlign: "left" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  📄 Terms of Service & Trading
                </button>
              </li>
              <li>
                <button
                  onClick={() => onOpenLegal("cookies")}
                  style={{ color: "#cbd5e1", textAlign: "left" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  🍪 Cookie & Local Storage Policy
                </button>
              </li>
              <li>
                <button
                  onClick={() => onOpenLegal("sla")}
                  style={{ color: "#cbd5e1", textAlign: "left" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  🚚 Cold-Chain Freshness SLA
                </button>
              </li>
              <li>
                <button
                  onClick={() => onOpenLegal("contact")}
                  style={{ color: "#cbd5e1", textAlign: "left" }}
                  onMouseEnter={(e) => (e.target.style.color = "#34d399")}
                  onMouseLeave={(e) => (e.target.style.color = "#cbd5e1")}
                >
                  📞 Grievance Officer & 24/7 Support
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Sub-Bar */}
        <div
          style={{
            borderTop: "1px solid rgba(255, 255, 255, 0.1)",
            paddingTop: 24,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 16,
            fontSize: 12.5,
            color: "#94a3b8",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>© 2026 MandiPulse AI Technologies Inc. Built with</span>
            <Heart size={14} color="#ef4444" fill="#ef4444" />
            <span>for Indian Farmers & Zero Food Spoilage.</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, color: "#6ee7b7" }}>
              <ShieldCheck size={15} />
              <span>Isolated Local Store Encrypted</span>
            </span>
            <span style={{ color: "#475569" }}>•</span>
            <span>FastAPI 2.0 + n8n LangChain</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
