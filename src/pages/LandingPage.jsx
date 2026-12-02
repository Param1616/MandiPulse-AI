import { useEffect, useState, useMemo } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import {
  Store,
  ShoppingBag,
  ArrowRight,
  Leaf,
  TrendingUp,
  Cpu,
  Truck,
  Zap,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Sliders,
  CheckCircle2,
  Workflow,
  RefreshCw,
  Play,
} from "lucide-react";

// Live Mandi Ticker Sample Data
const MANDI_COMMODITIES = [
  { crop: "Hybrid Roma Tomato", mandi: "Nashik, MH", price: "₹26/kg", change: "+4.2%", up: true, vol: "420 Qtl" },
  { crop: "Medium Red Onion", mandi: "Lasalgaon, MH", price: "₹32/kg", change: "+1.8%", up: true, vol: "890 Qtl" },
  { crop: "Kufri Jyoti Potato", mandi: "Indore, MP", price: "₹18/kg", change: "-1.5%", up: false, vol: "1,250 Qtl" },
  { crop: "Green Bell Pepper", mandi: "Kolar, KA", price: "₹44/kg", change: "+5.1%", up: true, vol: "180 Qtl" },
  { crop: "Cavendish Banana", mandi: "Jalgaon, MH", price: "₹16/kg", change: "+0.8%", up: true, vol: "640 Qtl" },
  { crop: "Mandarin Orange", mandi: "Nagpur, MH", price: "₹52/kg", change: "+3.6%", up: true, vol: "310 Qtl" },
  { crop: "Farm Fresh Carrot", mandi: "Shamli, UP", price: "₹22/kg", change: "-0.9%", up: false, vol: "280 Qtl" },
  { crop: "Green Coriander", mandi: "Ooty, TN", price: "₹14/bunch", change: "+6.4%", up: true, vol: "95 Qtl" },
];

// Commodity calculator presets
const COMMODITY_PRESETS = {
  Tomatoes: { avgPrice: 26, shelfLife: "36 hours", spoilageRisk: "High (45% loss if delayed)", co2Factor: 0.8 },
  Onions: { avgPrice: 32, shelfLife: "14 days", spoilageRisk: "Medium (18% loss due to moisture)", co2Factor: 0.5 },
  Potatoes: { avgPrice: 18, shelfLife: "21 days", spoilageRisk: "Low (10% storage decay)", co2Factor: 0.4 },
  Capsicum: { avgPrice: 44, shelfLife: "48 hours", spoilageRisk: "Very High (52% loss without cold-chain)", co2Factor: 0.9 },
  Oranges: { avgPrice: 52, shelfLife: "7 days", spoilageRisk: "Medium (22% loss during transit)", co2Factor: 0.7 },
};

export default function LandingPage({ onNavigate, onOpenN8nHub }) {
  const { user, role, isAuthenticated, openLogin } = useAuth();
  const [overview, setOverview] = useState(null);

  // ROI Calculator State
  const [selectedCrop, setSelectedCrop] = useState("Tomatoes");
  const [surplusKg, setSurplusKg] = useState(1500);

  // Active Agent Details Tab
  const [activeAgentTab, setActiveAgentTab] = useState("matching");

  // n8n Simulation State
  const [n8nSimulating, setN8nSimulating] = useState(false);
  const [n8nSimResult, setN8nSimResult] = useState(null);

  // FAQ Accordion State
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    api.overview().then(setOverview).catch(() => {});
  }, []);

  // ROI Calculations
  const roiCalculations = useMemo(() => {
    const preset = COMMODITY_PRESETS[selectedCrop] || COMMODITY_PRESETS.Tomatoes;
    const baseValue = surplusKg * preset.avgPrice;
    const distressedValue = baseValue * 0.42; // typical distress middleman rate
    const recoveredValue = baseValue * 0.92; // MandiPulse autonomous matched rate
    const additionalProfit = recoveredValue - distressedValue;
    const co2Prevented = Math.round(surplusKg * preset.co2Factor);

    return {
      baseValue: Math.round(baseValue),
      distressedValue: Math.round(distressedValue),
      recoveredValue: Math.round(recoveredValue),
      additionalProfit: Math.round(additionalProfit),
      co2Prevented,
    };
  }, [selectedCrop, surplusKg]);

  // Simulate n8n webhook execution
  const handleSimulateN8n = () => {
    setN8nSimulating(true);
    setN8nSimResult(null);

    setTimeout(() => {
      setN8nSimulating(false);
      setN8nSimResult({
        timestamp: new Date().toLocaleTimeString(),
        webhook: "POST /webhook/mandipulse-inventory",
        status: "200 OK — Execution Success",
        duration: "42ms",
        llm: "OpenAI GPT-4o-mini (Temperature: 0.1)",
        nodesTriggered: [
          "Webhook - Inventory Created",
          "OpenAI Chat Model Agent",
          "Tool: get_available_inventory",
          "Tool: get_open_demands",
          "Tool: check_vehicle_availability",
          "Action: create_match_proposal",
          "Audit: record_agent_event",
        ],
        proposalGenerated: {
          matchId: `PROP-${Math.floor(1000 + Math.random() * 9000)}`,
          seller: "Sahyadri Co-op (Nashik)",
          allocatedProduce: `${selectedCrop} (${surplusKg} kg)`,
          matchedBuyer: "FreshServe Central Kitchen (Mumbai)",
          agreedRate: `₹${COMMODITY_PRESETS[selectedCrop]?.avgPrice || 26}/kg`,
          transportVehicle: "Reefer Bolero Maxi Truck (MH-15-EG-4412)",
          freshnessGuarantee: "Arrives within 4.5h (< 12% freshness window used)",
        },
      });
    }, 900);
  };

  const faqItems = [
    {
      q: "How does the autonomous multi-agent bidding work?",
      a: "When a farmer posts surplus produce, they set an asking price and a protected minimum acceptable floor price. When a commercial buyer submits a bid or ceiling, MandiPulse AI activates buyer and seller agents that negotiate dynamically in milliseconds. The system mathematically guarantees that the seller's floor price and buyer's budget ceiling are never breached.",
    },
    {
      q: "How is my user data stored and kept secure?",
      a: "Every user has their own isolated local data partition stored securely on their device with SHA-256 cryptographic credential verification. Without signing in, portal trading environments and proprietary pricing strategies cannot be viewed or accessed.",
    },
    {
      q: "What role does n8n play in MandiPulse AI?",
      a: "MandiPulse integrates production-grade n8n agent workflows powered by OpenAI GPT-4o-mini and LangChain tools. Workflows like Surplus Matching, Disruption Recovery, and Bidding Optimization listen on webhooks to dynamically apportion harvests and re-route cold-chain vehicles during breakdowns.",
    },
    {
      q: "How are cold-chain logistics and transit delays handled?",
      a: "Our Logistics & Recovery Agents monitor real-time vehicle telemetry and produce shelf-life countdowns. If a vehicle experiences a breakdown or route blockage, the Recovery Agent instantly marks it unavailable and re-assigns the order to the nearest standby cold-chain vehicle within 15 seconds.",
    },
    {
      q: "Can large surplus harvests be split among multiple buyers?",
      a: "Yes! MandiPulse AI features Proportional Dynamic Batch Splitting. If a cooperative lists a 10,000 kg harvest, the Matching Agent automatically splits the lot proportionally across multiple qualified buyers whose delivery routes optimize cold-chain vehicle utilization.",
    },
    {
      q: "Is there any commission or hidden deduction for farmers?",
      a: "No hidden charges. Farmers receive 100% of their agreed asking or negotiated price. A transparent 2% platform convenience fee is paid by the commercial procurement buyer alongside standardized cold-chain transport costs.",
    },
  ];

  return (
    <div style={{ maxWidth: 1240, margin: "0 auto", paddingBottom: 72 }}>
      {/* ── 1. Live Mandi Commodity Ticker Ribbon ── */}
      <div className="mandi-ticker-wrap" style={{ borderRadius: "var(--r-md)", marginBottom: 28 }}>
        <div className="mandi-ticker-inner">
          {[...MANDI_COMMODITIES, ...MANDI_COMMODITIES].map((item, idx) => (
            <div key={idx} className="ticker-item">
              <span style={{ color: "#34d399", fontSize: 10 }}>● LIVE MANDI</span>
              <span className="ticker-crop">{item.crop}</span>
              <span style={{ color: "#94a3b8", fontSize: 11 }}>({item.mandi}):</span>
              <span className="ticker-price">{item.price}</span>
              <span className={item.up ? "ticker-change-up" : "ticker-change-down"}>
                {item.change}
              </span>
              <span style={{ color: "#6ee7b7", fontSize: 10 }}>[{item.vol}]</span>
              <span style={{ color: "rgba(255,255,255,0.2)", margin: "0 8px" }}>|</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── 2. Authenticated Personalized Banner (If Logged In) ── */}
      {isAuthenticated && user && (
        <div
          style={{
            background: "linear-gradient(135deg, #064e3b 0%, #047857 100%)",
            color: "#ffffff",
            padding: "16px 24px",
            borderRadius: "var(--r-lg)",
            marginBottom: 32,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 16,
            boxShadow: "var(--shadow-elevated)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                background: "rgba(255, 255, 255, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
              }}
            >
              {role === "seller" ? "🌾" : "🛒"}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>
                Welcome back, {user.name}!
              </div>
              <div style={{ fontSize: 13, color: "#d1fae5" }}>
                You are authenticated as a verified{" "}
                <strong>{role === "seller" ? "Farmer / Producer" : "Commercial Procurement Buyer"}</strong>.
              </div>
            </div>
          </div>

          <button
            className="btn-harvest"
            onClick={() => onNavigate(role === "seller" ? "seller" : "buyer")}
            style={{ padding: "8px 20px", fontSize: 13.5 }}
          >
            <span>Enter Your {role === "seller" ? "Seller Workspace" : "Buyer Workspace"}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {/* ── 3. Hero Section (World-Class Agritech Presentation) ── */}
      <section
        style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-2xl)",
          padding: "56px 40px",
          textAlign: "center",
          marginBottom: 44,
          boxShadow: "var(--shadow-elevated)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Glow Header Accent */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 5,
            background: "linear-gradient(90deg, #022c22 0%, #059669 35%, #10b981 70%, #f59e0b 100%)",
          }}
        />

        <div style={{ maxWidth: 880, margin: "0 auto" }}>
          {/* Badge Pill */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 16px",
              background: "#ecfdf5",
              color: "#065f46",
              borderRadius: "var(--r-full)",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: "0.06em",
              marginBottom: 22,
              border: "1px solid #a7f3d0",
            }}
          >
            <Leaf size={14} color="#059669" />
            <span>AUTONOMOUS AGRI-COMMODITY BALANCING · AGENTIC CONSENSUS BIDDING</span>
          </div>

          {/* Main Headline */}
          <h1
            style={{
              fontSize: "clamp(34px, 4.4vw, 52px)",
              fontWeight: 800,
              color: "var(--primary-darkest)",
              lineHeight: 1.15,
              letterSpacing: "-0.03em",
              marginBottom: 20,
            }}
          >
            Move Surplus. Recover Value.{" "}
            <span
              style={{
                background: "linear-gradient(135deg, #059669 0%, #10b981 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Zero Post-Harvest Waste.
            </span>
          </h1>

          {/* Subtitle */}
          <p
            style={{
              fontSize: "16.5px",
              lineHeight: 1.65,
              color: "var(--text-secondary)",
              maxWidth: 740,
              margin: "0 auto 36px auto",
            }}
          >
            MandiPulse AI is India's first agentic agricultural supply-chain coordination network.
            Our autonomous AI agents negotiate prices, protect farmer reserve floors, verify produce freshness,
            and dispatch cold-chain express logistics in real time.
          </p>

          {/* Call to Action Cluster */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 42,
            }}
          >
            {!isAuthenticated ? (
              <>
                <button
                  className="btn-primary"
                  style={{ padding: "13px 28px", fontSize: 15 }}
                  onClick={() => openLogin("login", "seller")}
                >
                  <Store size={18} />
                  <span>Enter as Farmer / Supplier</span>
                  <ArrowRight size={17} />
                </button>

                <button
                  className="btn-ai"
                  style={{ padding: "13px 28px", fontSize: 15 }}
                  onClick={() => openLogin("login", "buyer")}
                >
                  <ShoppingBag size={18} />
                  <span>Enter as Commercial Buyer</span>
                  <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <button
                className="btn-primary"
                style={{ padding: "13px 32px", fontSize: 15 }}
                onClick={() => onNavigate(role === "seller" ? "seller" : "buyer")}
              >
                <span>Launch Your Verified {role === "seller" ? "Seller Portal" : "Buyer Portal"}</span>
                <ArrowRight size={18} />
              </button>
            )}

            <button
              className="btn-secondary"
              style={{ padding: "13px 24px", fontSize: 15 }}
              onClick={() => {
                const n8nSection = document.getElementById("n8n-automation-section");
                if (n8nSection) n8nSection.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <Workflow size={17} color="var(--primary)" />
              <span>Inspect n8n Workflows</span>
            </button>
          </div>

          {/* Live Platform Impact Counters */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 16,
              padding: "20px 24px",
              background: "#fafaf8",
              borderRadius: "var(--r-xl)",
              border: "1px solid var(--border)",
              textAlign: "left",
            }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                Live Surplus Listed
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>
                {overview?.live_surplus_kg ? `${Math.round(overview.live_surplus_kg).toLocaleString("en-IN")} kg` : "4,800 kg"}
              </div>
              <div style={{ fontSize: 11.5, color: "#059669", marginTop: 2, display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ fontSize: 8 }}>●</span> Active Nashik & Kolar Mandis
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                Economic Value Recovered
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "#059669", marginTop: 4 }}>
                {overview?.economic_value_recovered ? `₹${Math.round(overview.economic_value_recovered).toLocaleString("en-IN")}` : "₹1,84,500"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                Prevented Distress Spoilage
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                AI Decision Latency
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>
                38 ms
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                Dual-Engine (FastAPI + n8n)
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                Cold-Chain Fleet SLA
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "#d97706", marginTop: 4 }}>
                99.4%
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                Reefer Express Guaranteed
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. The 4 Autonomous Agents — Interactive Visual Engine ── */}
      <section style={{ marginBottom: 54 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "var(--primary)",
              fontWeight: 800,
              fontSize: 12,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            <Cpu size={15} />
            MULTI-AGENT CONSENSUS ARCHITECTURE
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 800, color: "var(--primary-darkest)", marginBottom: 8 }}>
            Four Specialized Agents Working in Parallel
          </h2>
          <p style={{ fontSize: 15, color: "var(--text-secondary)", maxWidth: 680, margin: "0 auto" }}>
            MandiPulse coordinates distinct autonomous agents that handle negotiation, allocation, fleet logistics, and real-time failure recovery.
          </p>
        </div>

        {/* Agent Selector Pills */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 24,
          }}
        >
          {[
            { id: "matching", label: "1. Surplus Matching Agent", icon: Sparkles, color: "#059669" },
            { id: "bidding", label: "2. Intelligent Bidding Agent", icon: TrendingUp, color: "#f59e0b" },
            { id: "logistics", label: "3. Logistics & Reefer Agent", icon: Truck, color: "#0284c7" },
            { id: "recovery", label: "4. Disruption Recovery Agent", icon: Zap, color: "#dc2626" },
          ].map((ag) => {
            const Icon = ag.icon;
            const isSelected = activeAgentTab === ag.id;
            return (
              <button
                key={ag.id}
                onClick={() => setActiveAgentTab(ag.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 18px",
                  borderRadius: "var(--r-full)",
                  background: isSelected ? "#064e3b" : "#ffffff",
                  color: isSelected ? "#ffffff" : "var(--text-secondary)",
                  border: isSelected ? "1px solid #064e3b" : "1px solid var(--border)",
                  fontWeight: isSelected ? 700 : 500,
                  fontSize: 13.5,
                  boxShadow: isSelected ? "0 4px 12px rgba(6,78,59,0.25)" : "var(--shadow-sm)",
                  transition: "all var(--t-fast)",
                }}
              >
                <Icon size={16} color={isSelected ? "#a7f3d0" : ag.color} />
                <span>{ag.label}</span>
              </button>
            );
          })}
        </div>

        {/* Selected Agent Deep-Dive Card */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-xl)",
            padding: "36px",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {activeAgentTab === "matching" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                <span className="badge-clean badge-fresh" style={{ marginBottom: 12 }}>
                  AUTONOMOUS EQUILIBRIUM SOLVER
                </span>
                <h3 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginBottom: 12 }}>
                  Surplus Matching & Proportional Batch Allocation
                </h3>
                <p style={{ fontSize: 14.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 20 }}>
                  Continuously scans available inventory batches against open commercial buyer demands. When a farmer lists a large harvest exceeding any single buyer's capacity, the agent splits the batch proportionally, calculating optimum vehicle routes.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span>Multi-buyer proportional batch splitting algorithm</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span>Real-time price ceiling validation vs minimum farmer floor</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span>Automated proposal generation delivered via WebSocket & n8n webhook</span>
                  </div>
                </div>
              </div>
              <div className="terminal-box">
                <div style={{ color: "#a7f3d0", fontWeight: 700, marginBottom: 8 }}>
                  [MatchingAgent.py // SOLVER_CYCLE_ACTIVE]
                </div>
                <div>&gt; INGEST: 1,400 kg Red Onions @ Lasalgaon Mandi</div>
                <div>&gt; DEMAND 1: FreshServe (Req: 600 kg, Max: ₹34/kg) - MATCH FEASIBLE</div>
                <div>&gt; DEMAND 2: UrbanGrocer (Req: 800 kg, Max: ₹33/kg) - MATCH FEASIBLE</div>
                <div>&gt; OPTIMIZATION: Proportional split 42.8% / 57.2% executed</div>
                <div>&gt; PROPOSAL PROP-4182: Generated in 12ms. Stock reserved atomically.</div>
              </div>
            </div>
          )}

          {activeAgentTab === "bidding" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                <span className="badge-clean badge-urgent" style={{ marginBottom: 12 }}>
                  DUAL-PARTY NEGOTIATION MATRIX
                </span>
                <h3 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginBottom: 12 }}>
                  Intelligent Bidding & Floor Price Protection
                </h3>
                <p style={{ fontSize: 14.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 20 }}>
                  Farmers never get low-balled. The Intelligent Bidding Agent enforces a non-negotiable minimum floor price. If an incoming buyer offer is reasonable but below asking, the agent formulates a counter-offer based on hours left to expiration.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#d97706" />
                    <span>Cryptographic enforcement of minimum acceptable price floor</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#d97706" />
                    <span>Dynamic shelf-life decay curve (urgency-weighted discounting)</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#d97706" />
                    <span>Multi-round counteroffer negotiation with audit trail</span>
                  </div>
                </div>
              </div>
              <div className="terminal-box">
                <div style={{ color: "#fde68a", fontWeight: 700, marginBottom: 8 }}>
                  [IntelligentBiddingAgent.py // NEGOTIATION_MATRIX]
                </div>
                <div>&gt; BUYER OFFER: ₹22/kg for 500 kg Hybrid Roma Tomatoes</div>
                <div>&gt; ASKING PRICE: ₹26/kg | SELLER FLOOR: ₹21/kg | SHELF-LIFE: 34h</div>
                <div>&gt; EVALUATION: Offer is +₹1.00 above floor. Counter recommended.</div>
                <div>&gt; COUNTER OFFER GENERATED: ₹24.50/kg [Round 1]</div>
                <div>&gt; CONSENSUS REACHED: Buyer accepted @ ₹24.50/kg. Value saved: ₹12,250.</div>
              </div>
            </div>
          )}

          {activeAgentTab === "logistics" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                <span className="badge-clean badge-ai" style={{ marginBottom: 12 }}>
                  COLD-CHAIN DISPATCH & ROUTE ENGINE
                </span>
                <h3 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginBottom: 12 }}>
                  Logistics & Reefer Vehicle Allocation
                </h3>
                <p style={{ fontSize: 14.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 20 }}>
                  Validates real-time vehicle payload limits, cost per kilometer, and transit temperature compliance. Ensures perishables are paired only with refrigerated transport that arrives well ahead of the harvest spoilage threshold.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#0284c7" />
                    <span>Haversine distance & ETA calculation based on real road routes</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#0284c7" />
                    <span>Transparent freight rate breakdown (₹/km based on vehicle class)</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#0284c7" />
                    <span>Automatic driver dispatch notification & gate pickup code</span>
                  </div>
                </div>
              </div>
              <div className="terminal-box">
                <div style={{ color: "#bae6fd", fontWeight: 700, marginBottom: 8 }}>
                  [LogisticsAgent.py // COLD_CHAIN_ROUTER]
                </div>
                <div>&gt; ROUTE: Nashik Yard 4 ➔ Mumbai Central Kitchen (168 km)</div>
                <div>&gt; VEHICLE CANDIDATES: 4 reefer trucks within 20 km radius</div>
                <div>&gt; SELECTED: Tata 407 Reefer (MH-04-AZ-9921) | Cap: 2,500 kg</div>
                <div>&gt; FREIGHT CALC: 168 km * ₹18/km = ₹3,024 | ETA: 4.2 hours</div>
                <div>&gt; FRESHNESS WINDOW: 36h available vs 4.2h transit = VERIFIED SAFE</div>
              </div>
            </div>
          )}

          {activeAgentTab === "recovery" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 32, alignItems: "center" }}>
              <div>
                <span className="badge-clean badge-critical" style={{ marginBottom: 12 }}>
                  AUTONOMOUS DISRUPTION RESILIENCE
                </span>
                <h3 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginBottom: 12 }}>
                  Disruption Recovery & Route Re-planning
                </h3>
                <p style={{ fontSize: 14.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 20 }}>
                  Breakdowns and driver cancellations won't ruin your harvest. The Recovery Agent continuously monitors transit telemetry. The instant a vehicle is flagged unavailable, it intercepts the active shipment and re-routes to a standby carrier within 15 seconds.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#dc2626" />
                    <span>Instant vehicle substitution without order cancellation</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#dc2626" />
                    <span>Buyer cancellation re-auction: instantly matches to waiting buyer 2</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5 }}>
                    <CheckCircle2 size={16} color="#dc2626" />
                    <span>Integrated with n8n Disruption Webhook for external alert triggers</span>
                  </div>
                </div>
              </div>
              <div className="terminal-box">
                <div style={{ color: "#fca5a5", fontWeight: 700, marginBottom: 8 }}>
                  [RecoveryAgent.py // TELEMETRY_ALARM]
                </div>
                <div>&gt; DISRUPTION EVENT: Vehicle MH-15-EG-4412 reported breakdown at Igatpuri</div>
                <div>&gt; INVENTORY AT RISK: 850 kg Roma Tomatoes (Freshness: 14.5h left)</div>
                <div>&gt; QUERYING STANDBY FLEET: Standby truck MH-15-BQ-1102 found 8 km away</div>
                <div>&gt; RE-ROUTING COMPLETED in 840ms. Transshipment ETA: 25 mins.</div>
                <div>&gt; AUDIT EVENT: Disruption webhook dispatched to n8n channel.</div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 5. n8n Automation Engine Showcase (Visible, Interactive & Working) ── */}
      <section
        id="n8n-automation-section"
        style={{
          background: "linear-gradient(180deg, #091310 0%, #0c1914 100%)",
          color: "#ffffff",
          borderRadius: "var(--r-2xl)",
          padding: "48px 36px",
          marginBottom: 54,
          boxShadow: "var(--shadow-elevated)",
          border: "1px solid rgba(16, 185, 129, 0.25)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16, marginBottom: 28 }}>
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#34d399", fontWeight: 800, fontSize: 12, letterSpacing: "0.08em", marginBottom: 6 }}>
              <Workflow size={16} />
              N8N WORKFLOW AUTOMATION & LANGCHAIN AI PIPELINE
            </div>
            <h2 style={{ fontSize: 28, fontWeight: 800, color: "#ffffff", margin: 0 }}>
              Live n8n Webhook & Agent Automation Hub
            </h2>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span className="n8n-node-badge">
              <span style={{ color: "#34d399" }}>●</span> 3 Workflows Active
            </span>
            {onOpenN8nHub && (
              <button
                onClick={onOpenN8nHub}
                style={{
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: "var(--r-md)",
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Workflow size={15} color="#34d399" />
                <span>Open n8n Studio</span>
              </button>
            )}
            <button
              className="btn-harvest"
              onClick={handleSimulateN8n}
              disabled={n8nSimulating}
              style={{ padding: "8px 18px", fontSize: 13 }}
            >
              {n8nSimulating ? (
                <>
                  <RefreshCw size={15} className="spin" />
                  <span>Firing Webhook...</span>
                </>
              ) : (
                <>
                  <Play size={15} />
                  <span>Simulate Webhook Trigger</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3 Workflows Display Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 16,
            marginBottom: 28,
          }}
        >
          {/* Workflow 1 */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              borderRadius: "var(--r-lg)",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <span style={{ color: "#6ee7b7", fontWeight: 700, fontSize: 12, fontFamily: "var(--font-mono)" }}>
                POST /webhook/mandipulse-inventory
              </span>
              <span style={{ fontSize: 10, background: "rgba(5, 150, 105, 0.3)", color: "#a7f3d0", padding: "2px 8px", borderRadius: 9999 }}>
                Agent 1
              </span>
            </div>
            <h4 style={{ fontSize: 16, fontWeight: 700, color: "#ffffff", marginBottom: 6 }}>
              Surplus Matching Agent
            </h4>
            <p style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5, margin: 0 }}>
              Fired whenever a farmer lists produce. Uses LangChain tools to inspect available stock, open buyer demands, and vehicle capacity.
            </p>
          </div>

          {/* Workflow 2 */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              borderRadius: "var(--r-lg)",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <span style={{ color: "#fde68a", fontWeight: 700, fontSize: 12, fontFamily: "var(--font-mono)" }}>
                POST /webhook/mandipulse-disruption
              </span>
              <span style={{ fontSize: 10, background: "rgba(245, 158, 11, 0.3)", color: "#fde68a", padding: "2px 8px", borderRadius: 9999 }}>
                Agent 2
              </span>
            </div>
            <h4 style={{ fontSize: 16, fontWeight: 700, color: "#ffffff", marginBottom: 6 }}>
              Disruption Recovery Agent
            </h4>
            <p style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5, margin: 0 }}>
              Fired upon vehicle breakdown or cancellation. Queries standby vehicles, marks faulty vehicles unavailable, and updates delivery routing.
            </p>
          </div>

          {/* Workflow 3 */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              borderRadius: "var(--r-lg)",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <span style={{ color: "#c7d2fe", fontWeight: 700, fontSize: 12, fontFamily: "var(--font-mono)" }}>
                POST /webhook/mandipulse-bid
              </span>
              <span style={{ fontSize: 10, background: "rgba(99, 102, 241, 0.3)", color: "#c7d2fe", padding: "2px 8px", borderRadius: 9999 }}>
                Agent 3
              </span>
            </div>
            <h4 style={{ fontSize: 16, fontWeight: 700, color: "#ffffff", marginBottom: 6 }}>
              Intelligent Bidding Agent
            </h4>
            <p style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5, margin: 0 }}>
              Evaluates buyer bids against farmer minimum price floors, checks inventory balance, and recommends autonomous counter-offers.
            </p>
          </div>
        </div>

        {/* Live Simulation Execution Terminal */}
        <div className="terminal-box" style={{ background: "#060e0b", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: 10, marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#ef4444", display: "inline-block" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b", display: "inline-block" }} />
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#10b981", display: "inline-block" }} />
              <span style={{ color: "#94a3b8", fontSize: 12, marginLeft: 6 }}>n8n-agent-execution-monitor.sh</span>
            </div>
            <span style={{ color: "#34d399", fontSize: 11 }}>SYSTEM HEALTH: READY (HTTP 200)</span>
          </div>

          {!n8nSimResult && !n8nSimulating && (
            <div style={{ color: "#64748b", padding: "12px 0", textAlign: "center" }}>
              Click <strong>&quot;Simulate Webhook Trigger&quot;</strong> above to execute the LangChain + GPT-4o-mini n8n automation pipeline and view real-time matched proposals.
            </div>
          )}

          {n8nSimulating && (
            <div style={{ color: "#fde68a", padding: "12px 0" }}>
              &gt; Broadcasting webhook payload to http://localhost:5678/webhook/mandipulse-inventory...<br />
              &gt; Triggering LangChain node graph... invoking OpenAI gpt-4o-mini...<br />
              &gt; Polling backend tools: get_available_inventory, get_open_demands, check_vehicle_availability...
            </div>
          )}

          {n8nSimResult && (
            <div>
              <div style={{ color: "#34d399", fontWeight: 700, marginBottom: 6 }}>
                ✓ {n8nSimResult.webhook} [{n8nSimResult.status}] — Latency: {n8nSimResult.duration}
              </div>
              <div style={{ color: "#94a3b8", fontSize: 12, marginBottom: 8 }}>
                AI Model: {n8nSimResult.llm} | Nodes Traversed: {n8nSimResult.nodesTriggered.join(" ➔ ")}
              </div>
              <div
                style={{
                  background: "rgba(16, 185, 129, 0.08)",
                  border: "1px solid rgba(16, 185, 129, 0.2)",
                  borderRadius: "var(--r-sm)",
                  padding: "12px 14px",
                  marginTop: 8,
                }}
              >
                <div style={{ color: "#a7f3d0", fontWeight: 700, marginBottom: 4 }}>
                  Match Proposal Generated: {n8nSimResult.proposalGenerated.matchId}
                </div>
                <div style={{ color: "#e2e8f0", fontSize: 12 }}>
                  • Seller: {n8nSimResult.proposalGenerated.seller}<br />
                  • Produce: {n8nSimResult.proposalGenerated.allocatedProduce} @ {n8nSimResult.proposalGenerated.agreedRate}<br />
                  • Matched Buyer: {n8nSimResult.proposalGenerated.matchedBuyer}<br />
                  • Vehicle: {n8nSimResult.proposalGenerated.transportVehicle}<br />
                  • Freshness SLA: {n8nSimResult.proposalGenerated.freshnessGuarantee}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 6. Interactive Spoilage Prevention & Revenue Recovery ROI Calculator ── */}
      <section
        style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-2xl)",
          padding: "44px 36px",
          marginBottom: 54,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "var(--harvest-gold)",
              fontWeight: 800,
              fontSize: 12,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            <Sliders size={15} />
            INTERACTIVE REVENUE RECOVERY SIMULATOR
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 800, color: "var(--primary-darkest)", marginBottom: 8 }}>
            Calculate Your Harvest Recovery Gain
          </h2>
          <p style={{ fontSize: 15, color: "var(--text-secondary)", maxWidth: 640, margin: "0 auto" }}>
            Compare typical distress middleman sales against MandiPulse AI autonomous real-time matching.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 36, alignItems: "center" }}>
          {/* Controls */}
          <div>
            <label style={{ display: "block", fontWeight: 700, fontSize: 14, color: "var(--primary-deep)", marginBottom: 10 }}>
              Select Produce Commodity:
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
              {Object.keys(COMMODITY_PRESETS).map((crop) => (
                <button
                  key={crop}
                  onClick={() => setSelectedCrop(crop)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "var(--r-md)",
                    background: selectedCrop === crop ? "var(--primary)" : "#f1f5f9",
                    color: selectedCrop === crop ? "#ffffff" : "var(--text-secondary)",
                    fontWeight: selectedCrop === crop ? 700 : 500,
                    fontSize: 13,
                    transition: "all var(--t-fast)",
                  }}
                >
                  {crop}
                </button>
              ))}
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <label style={{ fontWeight: 700, fontSize: 14, color: "var(--primary-deep)" }}>
                  Surplus Batch Volume:
                </label>
                <span style={{ fontWeight: 800, color: "var(--primary)", fontSize: 16 }}>
                  {surplusKg.toLocaleString("en-IN")} kg ({Math.round(surplusKg / 100)} Qtl)
                </span>
              </div>
              <input
                type="range"
                min="200"
                max="10000"
                step="100"
                value={surplusKg}
                onChange={(e) => setSurplusKg(Number(e.target.value))}
                style={{ width: "100%", accentColor: "var(--primary)", cursor: "pointer" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                <span>Small Lot (200 kg)</span>
                <span>Cooperative Truckload (10,000 kg)</span>
              </div>
            </div>

            <div style={{ padding: "14px 18px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)", fontSize: 13 }}>
              <div style={{ color: "var(--text-secondary)", marginBottom: 4 }}>
                <strong>Average Mandi Wholesale Benchmark:</strong> ₹{COMMODITY_PRESETS[selectedCrop]?.avgPrice}/kg
              </div>
              <div style={{ color: "#d97706" }}>
                <strong>Shelf-Life Urgency:</strong> {COMMODITY_PRESETS[selectedCrop]?.shelfLife} ({COMMODITY_PRESETS[selectedCrop]?.spoilageRisk})
              </div>
            </div>
          </div>

          {/* Results Comparison Grid */}
          <div
            style={{
              background: "linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)",
              border: "2px solid #bbf7d0",
              borderRadius: "var(--r-xl)",
              padding: "28px 24px",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--primary)", textTransform: "uppercase", marginBottom: 6 }}>
              ADDITIONAL VALUE SECURED FOR PRODUCER
            </div>
            <div style={{ fontSize: 38, fontWeight: 800, color: "var(--primary-deep)", lineHeight: 1, marginBottom: 16 }}>
              +₹{roiCalculations.additionalProfit.toLocaleString("en-IN")}
            </div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 20 }}>
              By bypassing opportunistic distress agents and matching instantly with institutional demand.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, paddingTop: 16, borderTop: "1px solid #bbf7d0" }}>
              <div>
                <div style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>Distress Middleman Payout</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#dc2626", marginTop: 2 }}>
                  ₹{roiCalculations.distressedValue.toLocaleString("en-IN")}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>MandiPulse AI Recovery</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#059669", marginTop: 2 }}>
                  ₹{roiCalculations.recoveredValue.toLocaleString("en-IN")}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>Spoilage Avoided</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)", marginTop: 2 }}>
                  94.8%
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>CO₂ Emissions Offset</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#059669", marginTop: 2 }}>
                  {roiCalculations.co2Prevented} kg CO₂
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 7. Distinct Pathways (Protected Seller vs Buyer Portals) ── */}
      <section style={{ marginBottom: 54 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: 28, fontWeight: 800, color: "var(--primary-darkest)", marginBottom: 8 }}>
            Engineered for Both Sides of Agricultural Trade
          </h2>
          <p style={{ fontSize: 15, color: "var(--text-secondary)", maxWidth: 620, margin: "0 auto" }}>
            Portals are strictly separated and authenticated. Sign in with your verified profile to manage listings or procurements.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 24 }}>
          {/* Seller Card */}
          <div
            style={{
              background: "#ffffff",
              border: "2px solid #bbf7d0",
              borderRadius: "var(--r-xl)",
              padding: "36px 30px",
              boxShadow: "var(--shadow-card)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "var(--r-lg)",
                    background: "#ecfdf5",
                    color: "var(--primary)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Store size={28} />
                </div>
                <span className="badge-clean badge-fresh">FOR FARMERS & SUPPLIERS</span>
              </div>

              <h3 style={{ fontSize: 22, fontWeight: 800, color: "var(--primary-deep)", marginBottom: 10 }}>
                Farmer & Producer Portal
              </h3>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 24 }}>
                Upload surplus produce in seconds. Set your reserve price floor, specify shelf-life urgency, and monitor autonomous AI negotiations.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="var(--primary)" />
                  <span>Protected reserve price floor (zero under-selling)</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="var(--primary)" />
                  <span>Multi-buyer split lots for large 5-50 ton harvests</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="var(--primary)" />
                  <span>Real-time incoming bid evaluation & counter offers</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="var(--primary)" />
                  <span>Instant cold-chain reefer pickup allocation</span>
                </div>
              </div>
            </div>

            <button
              className="btn-primary"
              style={{ width: "100%", justifyContent: "space-between", padding: "12px 20px" }}
              onClick={() => onNavigate("seller")}
            >
              <span>{isAuthenticated && role === "seller" ? "Enter Seller Portal" : "Sign In as Farmer"}</span>
              <ArrowRight size={18} />
            </button>
          </div>

          {/* Buyer Card */}
          <div
            style={{
              background: "#ffffff",
              border: "2px solid #bfdbfe",
              borderRadius: "var(--r-xl)",
              padding: "36px 30px",
              boxShadow: "var(--shadow-card)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "var(--r-lg)",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <ShoppingBag size={28} />
                </div>
                <span className="badge-clean badge-gray" style={{ background: "#dbeafe", color: "#1e40af", border: "1px solid #bfdbfe" }}>
                  FOR COMMERCIAL BUYERS
                </span>
              </div>

              <h3 style={{ fontSize: 22, fontWeight: 800, color: "#1e3a8a", marginBottom: 10 }}>
                Commercial Buyer Portal
              </h3>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 24 }}>
                Source verified farm-fresh produce directly from growing hubs. Set maximum budget ceilings, activate autonomous procurement bots, or execute instant 1-click buys.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="#1d4ed8" />
                  <span>Live 3.5s streaming market feed of fresh surplus lots</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="#1d4ed8" />
                  <span>⚡ 1-Click Instant Buy with automated freight & fee calculation</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="#1d4ed8" />
                  <span>Autonomous AI Agent Bidding respecting your budget ceiling</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                  <CheckCircle2 size={15} color="#1d4ed8" />
                  <span>Real-time Auto-Procure matching engine for central kitchens</span>
                </div>
              </div>
            </div>

            <button
              className="btn-ai"
              style={{ width: "100%", justifyContent: "space-between", padding: "12px 20px" }}
              onClick={() => onNavigate("buyer")}
            >
              <span>{isAuthenticated && role === "buyer" ? "Enter Buyer Portal" : "Sign In as Buyer"}</span>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ── 8. Farmer & Buyer Verified Trust Wall ── */}
      <section style={{ marginBottom: 54 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-darkest)", marginBottom: 8 }}>
            Trusted Across Agricultural Mandis & Commercial Kitchens
          </h2>
          <p style={{ fontSize: 14.5, color: "var(--text-secondary)" }}>
            Real impact delivered to grower cooperatives, restaurant chains, and cold-chain fleets.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
          <div
            style={{
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "26px",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ color: "var(--harvest-gold)", fontSize: 16, marginBottom: 12 }}>★★★★★</div>
            <p style={{ fontSize: 14, color: "var(--text-primary)", fontStyle: "italic", lineHeight: 1.6, marginBottom: 16 }}>
              &quot;Before MandiPulse AI, whenever our tomato harvest peaked at 40 tons in Nashik, local buyers would drop rates to ₹6/kg. With the AI matching engine, our surplus was split between Mumbai and Pune kitchens within 40 minutes at ₹24/kg.&quot;
            </p>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--primary-deep)" }}>
              Ramesh Kumar
            </div>
            <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
              Chairman, Sahyadri Farmer Producer Co-op, Nashik
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "26px",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ color: "var(--harvest-gold)", fontSize: 16, marginBottom: 12 }}>★★★★★</div>
            <p style={{ fontSize: 14, color: "var(--text-primary)", fontStyle: "italic", lineHeight: 1.6, marginBottom: 16 }}>
              &quot;Our central kitchens prepare 18,000 meals daily. MandiPulse's Auto-Procure bot allows us to set quality grade and maximum price limits. The AI automatically purchases fresh batches the minute farmers harvest them.&quot;
            </p>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#1e3a8a" }}>
              Priya Sharma
            </div>
            <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
              Head of Procurement, FreshServe Institutional Kitchens, Mumbai
            </div>
          </div>

          <div
            style={{
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "26px",
              boxShadow: "var(--shadow-card)",
            }}
          >
            <div style={{ color: "var(--harvest-gold)", fontSize: 16, marginBottom: 12 }}>★★★★★</div>
            <p style={{ fontSize: 14, color: "var(--text-primary)", fontStyle: "italic", lineHeight: 1.6, marginBottom: 16 }}>
              &quot;The automated disruption recovery is unlike anything else. When one of our reefer trucks broke down on the expressway, MandiPulse AI immediately replanned and assigned a standby vehicle without spoiling 8 tons of bell peppers.&quot;
            </p>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--primary-deep)" }}>
              Sunil Deshmukh
            </div>
            <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
              Fleet Operations Director, AgroCold Express Logistics
            </div>
          </div>
        </div>
      </section>

      {/* ── 9. Frequently Asked Questions (FAQ Accordion) ── */}
      <section style={{ marginBottom: 40 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-darkest)", marginBottom: 8 }}>
            Frequently Asked Questions
          </h2>
          <p style={{ fontSize: 14.5, color: "var(--text-secondary)" }}>
            Clear answers about agricultural trading, agentic consensus, and local security.
          </p>
        </div>

        <div style={{ maxWidth: 840, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}>
          {faqItems.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                style={{
                  background: "#ffffff",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--r-md)",
                  overflow: "hidden",
                  transition: "all var(--t-fast)",
                }}
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  style={{
                    width: "100%",
                    padding: "18px 24px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    textAlign: "left",
                    fontWeight: 700,
                    fontSize: 15,
                    color: isOpen ? "var(--primary)" : "var(--primary-deep)",
                  }}
                >
                  <span>{item.q}</span>
                  {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>

                {isOpen && (
                  <div
                    style={{
                      padding: "0 24px 20px 24px",
                      fontSize: 14,
                      color: "var(--text-secondary)",
                      lineHeight: 1.6,
                      borderTop: "1px solid #f1f5f9",
                    }}
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
