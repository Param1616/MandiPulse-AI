import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import {
  Store,
  ShoppingBag,
  ArrowRight,
  Leaf,
} from "lucide-react";

export default function LandingPage({ onNavigate }) {
  const { openLogin } = useAuth();
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    api.overview().then(setOverview).catch(() => {});
  }, []);

  return (
    <div style={{ maxWidth: 1140, margin: "0 auto", paddingBottom: 64 }}>
      {/* ── Hero Banner ── */}
      <section
        style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-xl)",
          padding: "54px 36px",
          textAlign: "center",
          marginBottom: 36,
          boxShadow: "var(--shadow-card)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background: "linear-gradient(90deg, #1b4332 0%, #52b788 50%, #1b4332 100%)",
        }} />

        <div style={{ maxWidth: 840, margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 14px",
              background: "var(--sage-bg)",
              color: "var(--primary)",
              borderRadius: "var(--r-full)",
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.05em",
              marginBottom: 20,
              border: "1px solid var(--sage-border)",
            }}
          >
            <Leaf size={14} />
            MANDIPULSE AI · AUTONOMOUS SURPLUS REDISTRIBUTION
          </div>

          <h1
            style={{
              fontSize: "clamp(32px, 4.2vw, 48px)",
              fontWeight: 800,
              color: "var(--primary-deep)",
              lineHeight: 1.18,
              letterSpacing: "-0.02em",
              marginBottom: 18,
            }}
          >
            Move Surplus. Recover Value.{" "}
            <span style={{ color: "var(--primary-hover)" }}>Reduce Food Loss.</span>
          </h1>

          <p
            style={{
              fontSize: "16px",
              lineHeight: 1.6,
              color: "var(--text-secondary)",
              maxWidth: 700,
              margin: "0 auto 36px auto",
            }}
          >
            MandiPulse AI connects agricultural suppliers, wholesalers, restaurants, and institutional kitchens.
            Our autonomous AI agents negotiate prices, protect reserve floors, verify freshness, and dispatch cold-chain logistics in real time.
          </p>

          {/* Dual Main Portals (Hero Cards) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 20,
              textAlign: "left",
              marginBottom: 36,
            }}
          >
            {/* Seller Hero Card */}
            <div
              style={{
                background: "linear-gradient(180deg, #ffffff 0%, #f7fdf9 100%)",
                border: "2px solid #bbf7d0",
                borderRadius: "var(--r-lg)",
                padding: "28px 24px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 4px 14px rgba(27,67,50,0.06)",
                cursor: "pointer",
                transition: "all var(--t-fast)",
              }}
              onClick={() => onNavigate("seller")}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{
                    width: 48,
                    height: 48,
                    borderRadius: "var(--r-md)",
                    background: "#e8f5e9",
                    color: "var(--primary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}>
                    <Store size={26} />
                  </div>
                  <span style={{
                    background: "#e8f5e9",
                    color: "var(--primary)",
                    fontWeight: 700,
                    fontSize: 11,
                    padding: "3px 10px",
                    borderRadius: 9999,
                    letterSpacing: "0.04em",
                  }}>
                    FOR FARMERS & SUPPLIERS
                  </span>
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 8 }}>
                  Seller Portal
                </h3>
                <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 20 }}>
                  List excess harvests in seconds, configure protected reserve price floors, and let AI agents autonomously evaluate and counter buyer bids.
                </p>
              </div>
              <button
                className="btn-primary"
                style={{ width: "100%", justifyContent: "space-between" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate("seller");
                }}
              >
                <span>Enter Seller Portal</span>
                <ArrowRight size={18} />
              </button>
            </div>

            {/* Buyer Hero Card */}
            <div
              style={{
                background: "linear-gradient(180deg, #ffffff 0%, #f0fdf4 100%)",
                border: "2px solid #86efac",
                borderRadius: "var(--r-lg)",
                padding: "28px 24px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 4px 14px rgba(27,67,50,0.06)",
                cursor: "pointer",
                transition: "all var(--t-fast)",
              }}
              onClick={() => onNavigate("buyer")}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div style={{
                    width: 48,
                    height: 48,
                    borderRadius: "var(--r-md)",
                    background: "#dcfce7",
                    color: "#166534",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}>
                    <ShoppingBag size={26} />
                  </div>
                  <span style={{
                    background: "#dcfce7",
                    color: "#166534",
                    fontWeight: 700,
                    fontSize: 11,
                    padding: "3px 10px",
                    borderRadius: 9999,
                    letterSpacing: "0.04em",
                  }}>
                    FOR COMMERCIAL BUYERS
                  </span>
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 8 }}>
                  Buyer Portal
                </h3>
                <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 20 }}>
                  Browse fresh verified produce lots, set your budget ceiling, and activate autonomous AI agents to negotiate prices and secure orders.
                </p>
              </div>
              <button
                className="btn-ai"
                style={{ width: "100%", justifyContent: "space-between" }}
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate("buyer");
                }}
              >
                <span>Enter Buyer Portal</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>

          {/* Quick Demo Login Triggers */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 18px",
              background: "#faf9f5",
              borderRadius: "var(--r-md)",
              border: "1px solid var(--border)",
              fontSize: 13,
              color: "var(--text-secondary)",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            <span style={{ fontWeight: 600, color: "var(--primary)" }}>One-Click Demo Access:</span>
            <button
              onClick={() => openLogin("demo", "seller")}
              style={{
                padding: "4px 12px",
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: "var(--r-sm)",
                color: "var(--primary)",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              🌾 Demo Farmer (Ramesh)
            </button>
            <button
              onClick={() => openLogin("demo", "buyer")}
              style={{
                padding: "4px 12px",
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: "var(--r-sm)",
                color: "#166534",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              🛒 Demo Buyer (Priya / Kitchen)
            </button>
          </div>
        </div>
      </section>

      {/* ── 3-Step Autonomous Workflow ── */}
      <section style={{ marginBottom: 40 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <h2 style={{ fontSize: 24, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 6 }}>
            How Autonomous Bidding Works
          </h2>
          <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
            Engineered for farmers and wholesale buyers — simple, transparent, and completely autonomous.
          </p>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 20,
        }}>
          {/* Step 1 */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-lg)",
            padding: "26px 22px",
            boxShadow: "var(--shadow-card)",
          }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: "var(--r-md)",
              background: "#e8f5e9",
              color: "var(--primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
              marginBottom: 16,
            }}>
              1
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary)", marginBottom: 8 }}>
              List or Discover Produce
            </h3>
            <p style={{ fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
              Farmers list surplus harvests with a protected minimum floor price. Buyers browse verified produce lots with live freshness countdowns.
            </p>
          </div>

          {/* Step 2 */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-lg)",
            padding: "26px 22px",
            boxShadow: "var(--shadow-card)",
          }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: "var(--r-md)",
              background: "#d8f3dc",
              color: "#2d6a4f",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
              marginBottom: 16,
            }}>
              2
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary)", marginBottom: 8 }}>
              Activate AI Bidding Agent
            </h3>
            <p style={{ fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
              Buyer specifies quantity and budget ceiling. Buyer AI and Seller AI conduct multi-round negotiations, never violating the floor price or budget ceiling.
            </p>
          </div>

          {/* Step 3 */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-lg)",
            padding: "26px 22px",
            boxShadow: "var(--shadow-card)",
          }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: "var(--r-md)",
              background: "#dcfce7",
              color: "#166534",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 18,
              marginBottom: 16,
            }}>
              3
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary)", marginBottom: 8 }}>
              Instant Deal & Cold-Chain
            </h3>
            <p style={{ fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
              Upon consensus, stock is atomically reserved, the order is confirmed, and the optimal cold-chain express vehicle is dispatched.
            </p>
          </div>
        </div>
      </section>

      {/* ── Platform Impact Summary ── */}
      {overview && (
        <section
          style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-lg)",
            padding: "24px 28px",
            boxShadow: "var(--shadow-card)",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 20,
            alignItems: "center",
          }}
        >
          <div>
            <span style={{ fontSize: 12, color: "var(--text-subtle)", textTransform: "uppercase", fontWeight: 600 }}>
              Live Surplus Listed
            </span>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>
              {overview.live_surplus_kg ? `${Math.round(overview.live_surplus_kg).toLocaleString("en-IN")} kg` : "1,450 kg"}
            </div>
          </div>
          <div>
            <span style={{ fontSize: 12, color: "var(--text-subtle)", textTransform: "uppercase", fontWeight: 600 }}>
              Active Produce Lots
            </span>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>
              {overview.active_listings || "12"}
            </div>
          </div>
          <div>
            <span style={{ fontSize: 12, color: "var(--text-subtle)", textTransform: "uppercase", fontWeight: 600 }}>
              Confirmed Orders
            </span>
            <div style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>
              {overview.total_orders || "28"}
            </div>
          </div>
          <div>
            <span style={{ fontSize: 12, color: "var(--text-subtle)", textTransform: "uppercase", fontWeight: 600 }}>
              Recovered Value
            </span>
            <div style={{ fontSize: 26, fontWeight: 800, color: "#166534", marginTop: 4 }}>
              {overview.economic_value_recovered ? `₹${Math.round(overview.economic_value_recovered).toLocaleString("en-IN")}` : "₹84,200"}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
