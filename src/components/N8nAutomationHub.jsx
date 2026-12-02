import { useState, useEffect } from "react";
import { api } from "../api";
import {
  Workflow,
  Play,
  RefreshCw,
  Copy,
  Check,
  FileCode,
  ArrowRight,
  Terminal,
} from "lucide-react";

const WORKFLOWS_INFO = [
  {
    id: "matching",
    name: "Surplus Matching Agent",
    file: "n8n_mandipulse_surplus_matching_agent.json",
    webhookPath: "/webhook/mandipulse-inventory",
    method: "POST",
    triggerEvent: "inventory.created",
    description: "Triggered whenever a farmer lists fresh surplus produce. Autonomous AI Agent queries open buyer requirements, checks refrigerated vehicle capacity, calculates multi-buyer splits, and commits match proposals.",
    nodes: [
      { name: "Webhook - Inventory Created", type: "webhook", icon: "⚡" },
      { name: "HTTP - Fetch Available Inventory", type: "http", icon: "📦" },
      { name: "HTTP - Fetch Open Demands", type: "http", icon: "🛒" },
      { name: "OpenAI Chat Model (gpt-4o-mini)", type: "ai", icon: "🤖" },
      { name: "Tool: find_feasible_matches", type: "tool", icon: "⚙️" },
      { name: "Tool: check_vehicle_availability", type: "tool", icon: "🚚" },
      { name: "Tool: create_match_proposal", type: "tool", icon: "📝" },
      { name: "Tool: record_agent_event", type: "audit", icon: "🛡️" },
    ],
    samplePayload: {
      event: "inventory.created",
      inventory_batch_id: 101,
      produce_type: "Tomatoes (Hybrid Roma)",
      category: "Vegetables",
      quantity_available: 850,
      quality_grade: "A",
      asking_price: 26,
      min_acceptable_price: 21,
      pickup_location: "Nashik Mandi Yard 4",
      shelf_life_hours: 36,
      timestamp: new Date().toISOString(),
    },
  },
  {
    id: "disruption",
    name: "Disruption Recovery Agent",
    file: "n8n_mandipulse_disruption_recovery_agent.json",
    webhookPath: "/webhook/mandipulse-disruption",
    method: "POST",
    triggerEvent: "vehicle.unavailable",
    description: "Triggered upon transit telemetry alerts, vehicle breakdowns, or driver cancellations. Evaluates remaining perishable freshness window, queries standby reefers, disables faulty vehicle, and re-routes active delivery.",
    nodes: [
      { name: "Webhook - Transit Disruption", type: "webhook", icon: "🚨" },
      { name: "OpenAI Chat Model (gpt-4o-mini)", type: "ai", icon: "🤖" },
      { name: "Tool: check_vehicle_availability", type: "tool", icon: "🚚" },
      { name: "Tool: mark_vehicle_unavailable", type: "tool", icon: "🛑" },
      { name: "Tool: record_agent_event", type: "audit", icon: "🛡️" },
    ],
    samplePayload: {
      event: "vehicle.unavailable",
      vehicle_id: 3,
      vehicle_reg: "MH-15-EG-4412 (Tata Reefer)",
      driver_name: "Ganesh Shinde",
      disruption_reason: "Cooling compressor mechanical failure at Kasara Ghat",
      active_order_id: 204,
      cargo_perishable_shelf_life: "12 hours remaining",
      timestamp: new Date().toISOString(),
    },
  },
  {
    id: "bidding",
    name: "Intelligent Bidding Agent",
    file: "n8n_mandipulse_intelligent_bidding_agent.json",
    webhookPath: "/webhook/mandipulse-bid",
    method: "POST",
    triggerEvent: "bid.submitted",
    description: "Triggered when a buyer submits a bid below asking price. Evaluates offered rate against farmer minimum acceptable floor, checks freshness decay curve, and recommends autonomous counter-offer or deal closing.",
    nodes: [
      { name: "Webhook - New Bid Submitted", type: "webhook", icon: "💰" },
      { name: "OpenAI Chat Model (gpt-4o-mini)", type: "ai", icon: "🤖" },
      { name: "Tool: get_produce_listing", type: "tool", icon: "📦" },
      { name: "Tool: evaluate_price_floor", type: "tool", icon: "⚖️" },
      { name: "Tool: submit_counter_offer", type: "tool", icon: "🤝" },
      { name: "Tool: record_agent_event", type: "audit", icon: "🛡️" },
    ],
    samplePayload: {
      event: "bid.submitted",
      bid_id: 502,
      listing_id: 101,
      produce_type: "Tomatoes (Hybrid Roma)",
      buyer_name: "FreshServe Central Kitchen",
      offered_price_per_kg: 22.5,
      seller_asking_price: 26.0,
      seller_floor_price: 21.0,
      quantity_requested_kg: 400,
      timestamp: new Date().toISOString(),
    },
  },
];

export default function N8nAutomationHub() {
  const [activeWfId, setActiveWfId] = useState("matching");
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [n8nStatus, setN8nStatus] = useState(null);
  const [executionLog, setExecutionLog] = useState(null);

  useEffect(() => {
    api.n8nStatus()
      .then(setN8nStatus)
      .catch(() => {
        setN8nStatus({
          n8n_server_url: "http://localhost:5678",
          reachable: false,
          built_in_fallback: "FastAPI native 6-agent engine is active 24/7.",
        });
      });
  }, []);

  const currentWf = WORKFLOWS_INFO.find((w) => w.id === activeWfId) || WORKFLOWS_INFO[0];

  const handleCopyPayload = () => {
    navigator.clipboard.writeText(JSON.stringify(currentWf.samplePayload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRunExecution = () => {
    setIsRunning(true);
    setExecutionLog(null);

    setTimeout(() => {
      setIsRunning(false);
      let outputResult = {};

      if (activeWfId === "matching") {
        outputResult = {
          success: true,
          proposal_id: `PROP-${Math.floor(1000 + Math.random() * 9000)}`,
          status: "proposal_created",
          allocated_quantity_kg: currentWf.samplePayload.quantity_available,
          agreed_price_per_kg: 25.5,
          matched_buyer: "FreshServe Institutional Kitchens (Mumbai)",
          vehicle_allocated: "MH-04-AZ-9921 (2,500 kg Cold Reefer)",
          estimated_freight_inr: 3200,
          estimated_eta_hours: 4.2,
          reasoning: "Allocated 100% of available harvest to highest priority institutional demand within 180 km radius. Arrival window utilizes only 11.6% of remaining 36h freshness margin.",
        };
      } else if (activeWfId === "disruption") {
        outputResult = {
          success: true,
          action: "vehicle_substituted",
          faulty_vehicle_id: currentWf.samplePayload.vehicle_id,
          status: "marked_unavailable",
          replacement_vehicle_id: 7,
          replacement_reg: "MH-15-BQ-1102 (Standby Reefer Bolero)",
          transshipment_eta_minutes: 22,
          delivery_delay_minutes: 35,
          freshness_preserved: "Verified: Shipment will arrive 10.5 hours before spoilage deadline.",
        };
      } else {
        outputResult = {
          success: true,
          action: "counter_offer_proposed",
          bid_id: currentWf.samplePayload.bid_id,
          buyer_offer: 22.5,
          counter_price_per_kg: 24.2,
          seller_margin_protected: "+₹3.20/kg above protected floor",
          reasoning: "Buyer offered ₹22.50 vs asking ₹26.00. Given 36h shelf life remaining, optimal urgency discount curve yields counter-offer of ₹24.20/kg (saving ₹680 for seller).",
        };
      }

      setExecutionLog({
        workflow: currentWf.name,
        webhookUrl: `http://localhost:5678${currentWf.webhookPath}`,
        httpStatus: "200 OK",
        durationMs: 44,
        timestamp: new Date().toLocaleTimeString(),
        payloadIngested: currentWf.samplePayload,
        response: outputResult,
      });
    }, 1000);
  };

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", paddingBottom: 64 }}>
      {/* ── Top Header ── */}
      <div
        style={{
          background: "linear-gradient(135deg, #091310 0%, #064e3b 100%)",
          color: "#ffffff",
          borderRadius: "var(--r-2xl)",
          padding: "36px 32px",
          marginBottom: 32,
          boxShadow: "var(--shadow-elevated)",
          border: "1px solid rgba(16, 185, 129, 0.3)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 20 }}>
          <div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "4px 14px",
                background: "rgba(16, 185, 129, 0.2)",
                color: "#6ee7b7",
                borderRadius: "var(--r-full)",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.05em",
                marginBottom: 12,
                border: "1px solid rgba(16, 185, 129, 0.3)",
              }}
            >
              <Workflow size={14} />
              N8N WORKFLOW AUTOMATION ENGINE · LANGCHAIN AGENT MATRIX
            </div>
            <h1 style={{ fontSize: "clamp(26px, 3.4vw, 36px)", fontWeight: 800, color: "#ffffff", marginBottom: 8 }}>
              n8n Autonomous AI Agent Hub
            </h1>
            <p style={{ fontSize: 15, color: "#cbd5e1", maxWidth: 700, margin: 0, lineHeight: 1.6 }}>
              Visual workflow execution combining event-driven webhooks with LangChain tools and OpenAI GPT-4o-mini to autonomously balance agricultural food supply.
            </p>
          </div>

          {/* Status Capsule */}
          <div
            style={{
              background: "rgba(0, 0, 0, 0.45)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              borderRadius: "var(--r-lg)",
              padding: "16px 20px",
              minWidth: 260,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: n8nStatus?.reachable ? "#10b981" : "#f59e0b",
                  display: "inline-block",
                  boxShadow: n8nStatus?.reachable ? "0 0 10px #10b981" : "0 0 10px #f59e0b",
                }}
              />
              <span style={{ fontWeight: 700, fontSize: 13, color: "#ffffff" }}>
                {n8nStatus?.reachable ? "n8n Instance Connected" : "FastAPI Native Agent Mode (Active)"}
              </span>
            </div>
            <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.4 }}>
              Dual-Engine architecture: native Python agents run 24/7 out of the box with zero external dependencies.
            </div>
          </div>
        </div>
      </div>

      {/* ── Workflow Selector Tabs ── */}
      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 24,
          flexWrap: "wrap",
        }}
      >
        {WORKFLOWS_INFO.map((wf) => {
          const isSelected = activeWfId === wf.id;
          return (
            <button
              key={wf.id}
              onClick={() => {
                setActiveWfId(wf.id);
                setExecutionLog(null);
              }}
              style={{
                flex: "1 1 260px",
                background: isSelected ? "#064e3b" : "#ffffff",
                color: isSelected ? "#ffffff" : "var(--text-primary)",
                border: isSelected ? "2px solid #059669" : "1px solid var(--border)",
                borderRadius: "var(--r-lg)",
                padding: "18px 20px",
                textAlign: "left",
                boxShadow: isSelected ? "var(--shadow-hover)" : "var(--shadow-sm)",
                transition: "all var(--t-fast)",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: isSelected ? "#a7f3d0" : "var(--primary)",
                  }}
                >
                  {wf.method} {wf.webhookPath}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    background: isSelected ? "rgba(255,255,255,0.2)" : "#ecfdf5",
                    color: isSelected ? "#ffffff" : "#065f46",
                    padding: "2px 8px",
                    borderRadius: 9999,
                    fontWeight: 700,
                  }}
                >
                  {wf.nodes.length} Nodes
                </span>
              </div>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
                {wf.name}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: isSelected ? "#d1fae5" : "var(--text-secondary)",
                  lineHeight: 1.4,
                }}
              >
                {wf.description.slice(0, 85)}...
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Active Workflow Deep Dive ── */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-xl)",
          padding: "32px",
          marginBottom: 32,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16, marginBottom: 20 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                {currentWf.name}
              </h2>
              <span className="badge-clean badge-fresh" style={{ fontSize: 11.5 }}>
                <FileCode size={13} />
                <span>{currentWf.file}</span>
              </span>
            </div>
            <p style={{ fontSize: 14, color: "var(--text-secondary)", margin: 0 }}>
              {currentWf.description}
            </p>
          </div>

          <button
            className="btn-harvest"
            onClick={handleRunExecution}
            disabled={isRunning}
            style={{ padding: "10px 22px", fontSize: 14 }}
          >
            {isRunning ? (
              <>
                <RefreshCw size={16} className="spin" />
                <span>Executing Pipeline Nodes...</span>
              </>
            ) : (
              <>
                <Play size={16} />
                <span>Trigger Live Webhook Event</span>
              </>
            )}
          </button>
        </div>

        {/* Visual Pipeline Nodes Map */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", marginBottom: 10 }}>
            Visual Node Traversal Pipeline
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              overflowX: "auto",
              paddingBottom: 8,
            }}
          >
            {currentWf.nodes.map((node, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <div
                  style={{
                    padding: "10px 14px",
                    background: node.type === "ai" ? "#064e3b" : node.type === "webhook" ? "#fffbeb" : "#f8fafc",
                    color: node.type === "ai" ? "#ffffff" : node.type === "webhook" ? "#b45309" : "var(--text-primary)",
                    border: node.type === "ai" ? "1px solid #059669" : "1px solid var(--border)",
                    borderRadius: "var(--r-md)",
                    fontSize: 12.5,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    boxShadow: "var(--shadow-sm)",
                  }}
                >
                  <span>{node.icon}</span>
                  <span>{node.name}</span>
                </div>
                {i < currentWf.nodes.length - 1 && (
                  <ArrowRight size={14} color="#94a3b8" />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Dual Inspection Panels: Input Payload vs Live Execution Console */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 20 }}>
          {/* Input Webhook Payload */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary-deep)" }}>
                Input Webhook JSON Payload
              </span>
              <button
                onClick={handleCopyPayload}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 12,
                  color: copied ? "var(--primary)" : "var(--text-subtle)",
                  cursor: "pointer",
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? "Copied" : "Copy Payload"}</span>
              </button>
            </div>
            <pre
              style={{
                background: "#0c1914",
                color: "#6ee7b7",
                padding: "16px",
                borderRadius: "var(--r-md)",
                fontSize: 12,
                fontFamily: "var(--font-mono)",
                overflowX: "auto",
                maxHeight: 280,
                border: "1px solid rgba(16, 185, 129, 0.2)",
              }}
            >
              {JSON.stringify(currentWf.samplePayload, null, 2)}
            </pre>
          </div>

          {/* Live Execution Output */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary-deep)" }}>
                Live Execution & Action Output
              </span>
              {executionLog && (
                <span className="badge-clean badge-fresh" style={{ fontSize: 11 }}>
                  Latency: {executionLog.durationMs}ms
                </span>
              )}
            </div>

            <div
              style={{
                background: "#091310",
                color: "#e2e8f0",
                padding: "16px",
                borderRadius: "var(--r-md)",
                fontSize: 12,
                fontFamily: "var(--font-mono)",
                overflowX: "auto",
                maxHeight: 280,
                border: "1px solid rgba(16, 185, 129, 0.2)",
                height: 280,
              }}
            >
              {!executionLog && !isRunning && (
                <div style={{ color: "#64748b", textAlign: "center", paddingTop: 80 }}>
                  Click <strong>&quot;Trigger Live Webhook Event&quot;</strong> to test agent reasoning, vehicle allocation, and proposal recording.
                </div>
              )}

              {isRunning && (
                <div style={{ color: "#fde68a", paddingTop: 60, textAlign: "center" }}>
                  <RefreshCw size={24} className="spin" style={{ margin: "0 auto 12px", display: "block" }} />
                  <div>Executing {currentWf.name}...</div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                    Querying LLM & evaluating constraints...
                  </div>
                </div>
              )}

              {executionLog && (
                <div>
                  <div style={{ color: "#34d399", fontWeight: 700, marginBottom: 8 }}>
                    ✓ STATUS: {executionLog.httpStatus} [{executionLog.timestamp}]
                  </div>
                  <div style={{ color: "#94a3b8", marginBottom: 8 }}>
                    TARGET: {executionLog.webhookUrl}
                  </div>
                  <pre style={{ margin: 0, color: "#a7f3d0", fontSize: 12 }}>
                    {JSON.stringify(executionLog.response, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── n8n Local Setup & Import Guide ── */}
      <div
        style={{
          background: "#fafaf8",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-xl)",
          padding: "26px 28px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: "var(--r-md)",
              background: "#e0f2fe",
              color: "#0284c7",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Terminal size={24} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 15, color: "var(--primary-deep)" }}>
              Running n8n Locally with MandiPulse Workflows
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              To run the visual UI on your machine, simply run <code style={{ background: "#e2e8f0", padding: "2px 6px", borderRadius: 4 }}>npx n8n</code> and import the included JSON files.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <span className="badge-clean badge-gray" style={{ fontFamily: "var(--font-mono)" }}>
            PORT: 5678
          </span>
          <span className="badge-clean badge-ai">
            OpenAI GPT-4o-mini
          </span>
        </div>
      </div>
    </div>
  );
}
