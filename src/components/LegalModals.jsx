import {
  X,
  ShieldCheck,
  FileText,
  Cookie,
  Truck,
  HelpCircle,
  Phone,
  Mail,
  MapPin,
} from "lucide-react";

export default function LegalModals({ activeModal, onClose, onSelectModal }) {
  if (!activeModal) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content-box"
        style={{ maxWidth: 760, maxHeight: "88vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Tabs */}
        <div className="modal-header" style={{ background: "#f8fafc", padding: "16px 24px" }}>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
            {[
              { id: "privacy", label: "Privacy Policy", icon: ShieldCheck },
              { id: "terms", label: "Terms of Service", icon: FileText },
              { id: "cookies", label: "Cookie Policy", icon: Cookie },
              { id: "sla", label: "Cold-Chain Quality SLA", icon: Truck },
              { id: "contact", label: "Grievance & Support", icon: HelpCircle },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeModal === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onSelectModal(tab.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 14px",
                    borderRadius: "var(--r-md)",
                    background: isSelected ? "#064e3b" : "transparent",
                    color: isSelected ? "#ffffff" : "var(--text-secondary)",
                    fontWeight: isSelected ? 700 : 500,
                    fontSize: 13,
                    transition: "all var(--t-fast)",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={onClose}
            className="btn-icon"
            style={{ width: 32, height: 32, marginLeft: 8 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body with Rich Content */}
        <div className="modal-body" style={{ padding: "28px 32px", maxHeight: "65vh", overflowY: "auto" }}>
          {activeModal === "privacy" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <ShieldCheck size={28} color="#059669" />
                <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                  Agricultural Privacy & Trade Data Policy
                </h2>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginBottom: 20 }}>
                Effective Date: November 2026 · Compliant with Digital Personal Data Protection Act (DPDP)
              </p>

              <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  1. Local-First Cryptographic Data Partitioning
                </h4>
                <p>
                  MandiPulse AI implements isolated user data partitions. All sensitive trade strategies, asking prices, floor tolerances, and transaction receipts are stored in partitioned, encrypted local browser stores. Your proprietary bidding strategies are never shared or commercialized.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  2. Farmer Reserve Floor Confidentiality
                </h4>
                <p>
                  A farmer's minimum acceptable floor price is strictly confidential. Bidding AI agents utilize zero-knowledge constraint evaluation: buyer agents cannot inspect the floor, only whether an offered rate is consensus-feasible.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  3. Geolocation & Farm Gate Privacy
                </h4>
                <p>
                  Exact farm coordinates are masked until a delivery proposal is formally confirmed and dispatched to verified cold-chain logistics carriers.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  4. n8n & External Webhooks
                </h4>
                <p>
                  Payloads transmitted to n8n webhook runners contain only transactional metadata (crop type, volume, grade, dispatch ETA) and omit private individual financial identifiers.
                </p>
              </div>
            </div>
          )}

          {activeModal === "terms" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <FileText size={28} color="#059669" />
                <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                  Platform Terms of Service & Trading Agreement
                </h2>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginBottom: 20 }}>
                Version 2.4 · Governed by Agricultural Produce Market Laws of India
              </p>

              <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  1. Autonomous AI Agent Binding Consensus
                </h4>
                <p>
                  When a Buyer Agent and Seller Agent reach automated consensus (either through Auto-Procure or Multi-Round Counteroffer consensus), the resulting order proposal is legally binding on both parties once confirmed on the ledger.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  2. Farmer Protection & Zero Unilateral Deductions
                </h4>
                <p>
                  Commercial buyers are prohibited from post-dispatch unilateral quality re-negotiations. Quality grade (A, B, or C) is certified at gate pickup by authorized cold-chain personnel.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  3. Transparent Platform Convenience Fee
                </h4>
                <p>
                  Farmers and agricultural cooperatives pay 0% listing commission. A flat 2% platform convenience fee is billed to the commercial purchasing enterprise alongside standardized reefer freight.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  4. Dispute Resolution & Re-Routing
                </h4>
                <p>
                  In the event of buyer cancellation during transit, the Disruption Recovery Agent automatically re-auctions the in-transit produce to standby buyers along the existing transit route.
                </p>
              </div>
            </div>
          )}

          {activeModal === "cookies" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <Cookie size={28} color="#d97706" />
                <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                  Cookie & Local Storage Policy
                </h2>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginBottom: 20 }}>
                How MandiPulse AI manages on-device state and security tokens
              </p>

              <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <p>
                  Unlike traditional ad-tracking websites, MandiPulse AI does not use tracking cookies for behavioral advertising or third-party profiling.
                </p>

                <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ padding: "14px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <div style={{ fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4 }}>
                      1. Essential Authentication Tokens (mandipulse_session)
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      Stores your active cryptographic JWT Bearer token and role association (Farmer vs Commercial Buyer) so you do not need to sign in repeatedly.
                    </div>
                  </div>

                  <div style={{ padding: "14px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <div style={{ fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4 }}>
                      2. Isolated User Data Store (mandipulse_store_[userId])
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      Saves your farm inventory lots, active bids, procurement orders, and notification history locally on your hardware.
                    </div>
                  </div>

                  <div style={{ padding: "14px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <div style={{ fontWeight: 700, color: "var(--primary-deep)", marginBottom: 4 }}>
                      3. Preference Flags (mandipulse_cookies_consent)
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      Remembers your consent preferences and dismissed platform alerts.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeModal === "sla" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <Truck size={28} color="#0284c7" />
                <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                  Cold-Chain Quality Guarantee & Freshness SLA
                </h2>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginBottom: 20 }}>
                Service Level Agreement for Refrigerated Express Transport
              </p>

              <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
                  <div style={{ padding: "16px", background: "#f0fdf4", borderRadius: "var(--r-md)", border: "1px solid #bbf7d0" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#065f46" }}>TEMPERATURE CONTROL</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "var(--primary-deep)", marginTop: 4 }}>+4°C to +8°C</div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>Continuous reefer telemetry logged every 60 seconds.</div>
                  </div>

                  <div style={{ padding: "16px", background: "#eff6ff", borderRadius: "var(--r-md)", border: "1px solid #bfdbfe" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#1e40af" }}>DISRUPTION RECOVERY SLA</div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "#1e3a8a", marginTop: 4 }}>&lt; 15 Minutes</div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>Standby vehicle dispatched within 15 minutes of breakdown.</div>
                  </div>
                </div>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  1. Perishable Freshness Window Guarantee
                </h4>
                <p>
                  Orders are dispatched only when the estimated transit time consumes less than 35% of the produce's remaining shelf life. If unexpected gridlock extends transit past the safety margin, the buyer is credited and the produce is re-routed to nearest food processing unit.
                </p>

                <h4 style={{ color: "var(--primary-deep)", fontSize: 16, fontWeight: 700, marginTop: 16, marginBottom: 8 }}>
                  2. Gate Inspection Protocol
                </h4>
                <p>
                  Every lot is cross-checked with a digital quality seal at pickup. Digital manifests are synchronized with the buyer dashboard in real time.
                </p>
              </div>
            </div>
          )}

          {activeModal === "contact" && (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
                <HelpCircle size={28} color="#059669" />
                <h2 style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", margin: 0 }}>
                  Grievance Redressal & Agritech Support
                </h2>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-subtle)", marginBottom: 20 }}>
                24/7 Farmer & Commercial Trader Support Team
              </p>

              <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                <p style={{ marginBottom: 20 }}>
                  Have questions about your crop settlement, vehicle routing, or n8n workflow integration? Our support team and agricultural grievance officers are available around the clock.
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <Phone size={18} color="var(--primary)" />
                    <div>
                      <div style={{ fontWeight: 700, color: "var(--primary-deep)" }}>Toll-Free Kisan & Trader Helpline</div>
                      <div style={{ color: "var(--text-secondary)" }}>1800-MANDI-PULSE (1800-626-3478) · Available in Hindi, Marathi, Punjabi & English</div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <Mail size={18} color="var(--primary)" />
                    <div>
                      <div style={{ fontWeight: 700, color: "var(--primary-deep)" }}>Official Escalation Email</div>
                      <div style={{ color: "var(--text-secondary)" }}>support@mandipulse.com · Grievance Officer: grievance@mandipulse.com</div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "#f8fafc", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <MapPin size={18} color="var(--primary)" />
                    <div>
                      <div style={{ fontWeight: 700, color: "var(--primary-deep)" }}>Agricultural Technology Head Office</div>
                      <div style={{ color: "var(--text-secondary)" }}>MandiPulse AI Technologies, APMC Market Yard Complex, Sector 19, Vashi, Navi Mumbai - 400705</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="modal-footer">
          <button className="btn-primary" onClick={onClose} style={{ padding: "8px 24px" }}>
            Close Window
          </button>
        </div>
      </div>
    </div>
  );
}
