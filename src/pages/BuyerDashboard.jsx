import { useEffect, useState, useCallback } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { parseApiDate } from "../utils/date";
import {
  ShoppingBag,
  Search,
  MapPin,
  Clock,
  Truck,
  X,
  Zap,
  Activity,
  RefreshCw,
} from "lucide-react";

const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n ?? "—");

function hoursLeft(until) {
  const expiry = parseApiDate(until);
  if (!expiry) return 0;
  return Math.max(0, (expiry - Date.now()) / 36e5);
}

function freshnessBadge(h) {
  if (h <= 0) return { cls: "badge-critical", label: "Expired" };
  if (h <= 6) return { cls: "badge-critical", label: `Critical: ${h.toFixed(1)}h left` };
  if (h <= 24) return { cls: "badge-urgent", label: `Urgent: ${h.toFixed(1)}h left` };
  return { cls: "badge-fresh", label: `Fresh: ${(h / 24).toFixed(1)}d left` };
}

export default function BuyerDashboard() {
  const { buyerUser, openLogin } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("marketplace"); // "marketplace" | "bids" | "feed" | "orders"
  const [surplusLots, setSurplusLots] = useState([]);
  const [suppliersMap, setSuppliersMap] = useState({});
  const [myBids, setMyBids] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [activityFeed, setActivityFeed] = useState([]);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [maxPriceFilter, setMaxPriceFilter] = useState("");

  // Autonomous Agent Negotiation Modal State
  const [negotiationLot, setNegotiationLot] = useState(null);
  const [negotiationForm, setNegotiationForm] = useState({
    requested_quantity: "50",
    max_price_per_kg: "22",
    target_price_per_kg: "18",
    delivery_location: "Mumbai Central Kitchen",
    delivery_preference: "delivery",
  });
  const [negotiatingState, setNegotiatingState] = useState("idle"); // "idle" | "running" | "completed"
  const [negotiationResult, setNegotiationResult] = useState(null);
  const [displayedRounds, setDisplayedRounds] = useState([]);

  // Load Marketplace & User Data safely
  const loadData = useCallback(async () => {
    try {
      const [allBatches, allSuppliers, feed] = await Promise.all([
        api.inventory().catch(() => []),
        api.suppliers().catch(() => []),
        api.negotiationFeed().catch(() => []),
      ]);

      const sMap = {};
      (allSuppliers || []).forEach((s) => {
        if (s && s.id) sMap[s.id] = s;
      });
      setSuppliersMap(sMap);

      // Available batches with stock
      const available = (allBatches || []).filter(
        (b) => b && (b.status === "available" || b.status === "active") && (b.quantity_available || 0) > 0
      );
      setSurplusLots(available);
      setActivityFeed(feed || []);

      // If buyer user is authenticated, load their bids & orders
      if (buyerUser) {
        const buyerId = buyerUser.buyer_id || buyerUser.id;
        const [bids, orders] = await Promise.all([
          api.buyerMyBids(buyerId).catch(() => []),
          api.orders().catch(() => []),
        ]);
        setMyBids(bids || []);
        const filteredOrders = (orders || []).filter((o) => o && o.buyer_id === buyerId);
        setMyOrders(filteredOrders);
      }
    } catch (err) {
      toast(err.message || "Failed to load marketplace lots", "error");
    }
  }, [buyerUser, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Open Autonomous Negotiation Modal
  const handleOpenNegotiation = (lot) => {
    if (!buyerUser) {
      toast("Please sign in as a Commercial Buyer to activate your AI agent.", "info");
      openLogin("login", "buyer");
      return;
    }

    setNegotiationLot(lot);
    setNegotiationForm({
      requested_quantity: String(Math.min(50, lot.quantity_available || 50)),
      max_price_per_kg: String(lot.asking_price || 25),
      target_price_per_kg: String(Math.round((lot.asking_price || 25) * 0.85)),
      delivery_location: buyerUser?.location || "Mumbai Central Kitchen",
      delivery_preference: "delivery",
    });
    setNegotiatingState("idle");
    setNegotiationResult(null);
    setDisplayedRounds([]);
  };

  // Run Autonomous Negotiation
  const handleStartNegotiation = async (e) => {
    e.preventDefault();
    if (!buyerUser || !negotiationLot) return;

    const buyerId = buyerUser.buyer_id || buyerUser.id;
    const qty = Number(negotiationForm.requested_quantity);
    const maxBudget = Number(negotiationForm.max_price_per_kg);
    const targetPrice = Number(negotiationForm.target_price_per_kg);

    if (qty <= 0 || maxBudget <= 0) {
      toast("Please enter a valid requested quantity and max price ceiling", "error");
      return;
    }
    if (qty > negotiationLot.quantity_available) {
      toast(`Requested quantity cannot exceed available stock (${negotiationLot.quantity_available}kg)`, "error");
      return;
    }

    setNegotiatingState("running");
    setDisplayedRounds([]);

    try {
      const res = await api.startNegotiation({
        listing_id: negotiationLot.id,
        buyer_id: buyerId,
        requested_quantity: qty,
        max_price_per_kg: maxBudget,
        target_price_per_kg: targetPrice > 0 ? targetPrice : undefined,
        delivery_preference: negotiationForm.delivery_preference,
        delivery_location: negotiationForm.delivery_location || buyerUser.location,
      });

      setNegotiationResult(res);

      // Animate rounds into view for intuitive user experience
      const timeline = res.timeline || [];
      for (let i = 0; i < timeline.length; i++) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        setDisplayedRounds((prev) => [...prev, timeline[i]]);
      }

      setNegotiatingState("completed");

      if (res.deal_reached) {
        toast(`🎉 Deal confirmed! Order #ORD-${res.order?.id} created at ₹${res.agreed_price}/kg!`, "success");
      } else {
        toast("Negotiation concluded without deal (reserve floor protected).", "info");
      }

      await loadData();
    } catch (err) {
      setNegotiatingState("idle");
      toast(err.message || "Autonomous negotiation failed", "error");
    }
  };

  // Safe Filtering
  const filteredLots = surplusLots.filter((lot) => {
    if (!lot) return false;
    const name = String(lot.produce_type || "").toLowerCase();
    const loc = String(lot.pickup_location || "").toLowerCase();
    const supName = String(suppliersMap[lot.supplier_id]?.name || "").toLowerCase();
    const term = searchTerm.toLowerCase();

    if (term && !name.includes(term) && !loc.includes(term) && !supName.includes(term)) {
      return false;
    }
    if (categoryFilter !== "ALL" && lot.category !== categoryFilter) {
      return false;
    }
    if (gradeFilter !== "ALL" && lot.quality_grade !== gradeFilter) {
      return false;
    }
    if (maxPriceFilter && Number(lot.asking_price || 0) > Number(maxPriceFilter)) {
      return false;
    }
    return true;
  });

  return (
    <div style={{ paddingBottom: 48 }}>
      {/* ── Top Header Banner ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 24,
        flexWrap: "wrap",
        gap: 16,
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-deep)" }}>
              Commercial Buyer Portal
            </h1>
            {buyerUser && (
              <span className="badge-clean badge-fresh" style={{ fontWeight: 700 }}>
                🛒 {buyerUser.name}
              </span>
            )}
          </div>
          <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
            Wholesale Surplus Marketplace · Autonomous AI Bidding & Allocation Mesh · Budget Ceilings Guaranteed
          </p>
        </div>

        {/* Sub Navigation Tabs */}
        <div style={{
          display: "flex",
          gap: 8,
          background: "rgba(244, 243, 236, 0.8)",
          padding: 4,
          borderRadius: "var(--r-md)",
          border: "1px solid var(--border)",
          flexWrap: "wrap",
        }}>
          <button
            onClick={() => setActiveTab("marketplace")}
            style={{
              padding: "8px 16px",
              borderRadius: "var(--r-sm)",
              fontSize: 13.5,
              fontWeight: activeTab === "marketplace" ? 700 : 500,
              background: activeTab === "marketplace" ? "#ffffff" : "transparent",
              color: activeTab === "marketplace" ? "var(--primary)" : "var(--text-secondary)",
              boxShadow: activeTab === "marketplace" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              cursor: "pointer",
            }}
          >
            Marketplace ({filteredLots.length})
          </button>
          <button
            onClick={() => {
              if (!buyerUser) {
                openLogin("login", "buyer");
                return;
              }
              setActiveTab("bids");
            }}
            style={{
              padding: "8px 16px",
              borderRadius: "var(--r-sm)",
              fontSize: 13.5,
              fontWeight: activeTab === "bids" ? 700 : 500,
              background: activeTab === "bids" ? "#ffffff" : "transparent",
              color: activeTab === "bids" ? "var(--primary)" : "var(--text-secondary)",
              boxShadow: activeTab === "bids" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              cursor: "pointer",
            }}
          >
            My Bids & Allocations ({myBids.length})
          </button>
          <button
            onClick={() => setActiveTab("feed")}
            style={{
              padding: "8px 16px",
              borderRadius: "var(--r-sm)",
              fontSize: 13.5,
              fontWeight: activeTab === "feed" ? 700 : 500,
              background: activeTab === "feed" ? "#ffffff" : "transparent",
              color: activeTab === "feed" ? "var(--primary)" : "var(--text-secondary)",
              boxShadow: activeTab === "feed" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Activity size={14} />
            <span>AI Activity Feed ({activityFeed.length})</span>
          </button>
          <button
            onClick={() => {
              if (!buyerUser) {
                openLogin("login", "buyer");
                return;
              }
              setActiveTab("orders");
            }}
            style={{
              padding: "8px 16px",
              borderRadius: "var(--r-sm)",
              fontSize: 13.5,
              fontWeight: activeTab === "orders" ? 700 : 500,
              background: activeTab === "orders" ? "#ffffff" : "transparent",
              color: activeTab === "orders" ? "var(--primary)" : "var(--text-secondary)",
              boxShadow: activeTab === "orders" ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
              cursor: "pointer",
            }}
          >
            My Orders ({myOrders.length})
          </button>
        </div>
      </div>

      {/* ── Tab 1: Marketplace View ── */}
      {activeTab === "marketplace" && (
        <div>
          {/* Search & Filter Bar */}
          <div style={{
            background: "#ffffff",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-lg)",
            padding: "16px 20px",
            marginBottom: 24,
            display: "flex",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
            boxShadow: "var(--shadow-sm)",
          }}>
            <div className="search-wrapper" style={{ flex: "1 1 240px" }}>
              <Search size={16} className="search-icon-pos" />
              <input
                className="input-clean"
                placeholder="Search produce name, location, or farm..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <select
              className="input-clean"
              style={{ width: "auto", minWidth: 140 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Fruits">Fruits</option>
              <option value="Grains">Grains</option>
              <option value="Herbs">Herbs</option>
            </select>

            <select
              className="input-clean"
              style={{ width: "auto", minWidth: 130 }}
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
            >
              <option value="ALL">All Grades</option>
              <option value="A">Grade A (Premium)</option>
              <option value="B">Grade B (Commercial)</option>
              <option value="C">Grade C (Bulk)</option>
            </select>

            <input
              type="number"
              className="input-clean"
              style={{ width: "auto", maxWidth: 140 }}
              placeholder="Max ₹/kg"
              value={maxPriceFilter}
              onChange={(e) => setMaxPriceFilter(e.target.value)}
            />
          </div>

          {/* Surplus Cards Grid */}
          {filteredLots.length === 0 ? (
            <div style={{
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "48px 24px",
              textAlign: "center",
            }}>
              <ShoppingBag size={42} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
              <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 6 }}>
                No surplus produce matches your filters
              </h3>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 16 }}>
                Try adjusting your search criteria or resetting filters to browse all available harvest lots.
              </p>
              <button
                className="btn-secondary"
                onClick={() => {
                  setSearchTerm("");
                  setCategoryFilter("ALL");
                  setGradeFilter("ALL");
                  setMaxPriceFilter("");
                }}
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid-cards">
              {filteredLots.map((lot) => {
                const supplier = suppliersMap[lot.supplier_id];
                const hours = hoursLeft(lot.usable_until);
                const badge = freshnessBadge(hours);

                return (
                  <div
                    key={lot.id}
                    className="marketplace-card"
                    style={{ padding: "22px 20px" }}
                  >
                    {/* Header */}
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)" }}>
                            {lot.produce_type}
                          </h3>
                          <span className="badge-clean badge-gray" style={{ fontSize: 11 }}>
                            Grade {lot.quality_grade}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
                          {lot.category} · Lot #{lot.id}
                        </div>
                      </div>

                      <span className={`badge-clean ${badge.cls}`}>
                        <Clock size={12} /> {badge.label}
                      </span>
                    </div>

                    {/* Stock & Pricing */}
                    <div style={{
                      background: "#faf9f5",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "var(--r-md)",
                      padding: "12px 14px",
                      marginBottom: 16,
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 10,
                    }}>
                      <div>
                        <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                          Available Quantity
                        </span>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-deep)" }}>
                          {fmt(lot.quantity_available)} {lot.unit || "kg"}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                          Asking Price
                        </span>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "#166534" }}>
                          ₹{lot.asking_price}/kg
                        </div>
                      </div>
                    </div>

                    {/* Supplier & Location */}
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 18 }}>
                      <div style={{ fontWeight: 600, color: "var(--primary-deep)" }}>
                        🌾 {supplier?.name || "Verified Farm Supplier"}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3 }}>
                        <MapPin size={13} color="var(--primary)" />
                        <span>{lot.pickup_location || supplier?.location || "Nashik Yard"}</span>
                      </div>
                    </div>

                    {/* Deploy AI Buying Agent Button */}
                    <button
                      className="btn-ai"
                      style={{ width: "100%", padding: "11px 16px" }}
                      onClick={() => handleOpenNegotiation(lot)}
                    >
                      <Zap size={16} />
                      <span>⚡ DEPLOY AI BUYING AGENT</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: My Bids & Allocations View ── */}
      {activeTab === "bids" && (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
        }}>
          {myBids.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
              You have not placed any bids yet. Deploy your AI Buying Agent on any marketplace produce lot.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#faf9f5", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Lot ID</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Quantity</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Offered Price</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Budget Ceiling</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Status</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Negotiation Trace</th>
                  </tr>
                </thead>
                <tbody>
                  {myBids.map((bid) => {
                    const isAllocated = bid.status === "accepted" || bid.status === "allocated";
                    const isOutbid = bid.status === "outbid";
                    const isNegotiating = bid.status === "negotiating" || bid.status === "pending";

                    return (
                      <tr key={bid.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "14px 18px", fontWeight: 700, color: "var(--primary-deep)" }}>
                          Lot #{bid.listing_id}
                        </td>
                        <td style={{ padding: "14px 18px", fontWeight: 600 }}>
                          {bid.requested_quantity} kg
                        </td>
                        <td style={{ padding: "14px 18px", fontWeight: 700, color: "var(--primary-deep)" }}>
                          ₹{bid.offered_price_per_kg}/kg
                        </td>
                        <td style={{ padding: "14px 18px", color: "var(--text-secondary)" }}>
                          {bid.max_budget ? `₹${bid.max_budget}/kg` : "—"}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <span className={`badge-clean ${
                            isAllocated ? "badge-fresh" :
                            isOutbid ? "badge-critical" :
                            bid.status === "rejected" ? "badge-critical" :
                            isNegotiating ? "badge-ai" : "badge-urgent"
                          }`}>
                            {isAllocated ? "Allocated / Deal Closed" :
                             isOutbid ? "Outbid" :
                             bid.status === "rejected" ? "Rejected" :
                             bid.status}
                          </span>
                        </td>
                        <td style={{ padding: "14px 18px", fontSize: 12.5, color: "var(--text-secondary)" }}>
                          {isAllocated ? (
                            <span style={{ color: "#166534", fontWeight: 700 }}>✓ Order Confirmed</span>
                          ) : isOutbid ? (
                            <span style={{ color: "#dc2626" }}>Outbid by higher competitor</span>
                          ) : bid.counter_price_per_kg ? (
                            <span>Seller countered: ₹{bid.counter_price_per_kg}/kg</span>
                          ) : (
                            <span>Autonomous Agentic Mesh</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Tab 3: Live AI Agent Activity Feed ── */}
      {activeTab === "feed" && (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          padding: "24px",
          boxShadow: "var(--shadow-card)",
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)" }}>
                AI Agent Live Activity & Negotiation Feed
              </h2>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
                Transparent round-by-round offers, counters, and split allocation traces across all produce listings.
              </p>
            </div>
            <button
              className="btn-secondary"
              style={{ padding: "6px 12px", fontSize: 12.5 }}
              onClick={loadData}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          {activityFeed.length === 0 ? (
            <div style={{ padding: "36px 20px", textAlign: "center", color: "var(--text-secondary)" }}>
              No negotiation activity logged yet. Deploy your AI Buying Agent to initiate real-time rounds.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {activityFeed.map((item) => {
                const isAccept = item.action.includes("accepted") || item.action.includes("allocated");
                const isReject = item.action.includes("reject") || item.action.includes("outbid");

                return (
                  <div
                    key={item.id}
                    style={{
                      padding: "14px 18px",
                      borderRadius: "var(--r-md)",
                      border: "1px solid var(--border)",
                      background: isAccept ? "#f0fdf4" : isReject ? "#fef2f2" : "#faf9f5",
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 16,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: "var(--primary-deep)" }}>
                          {item.actor_name}
                        </span>
                        <span className={`badge-clean ${
                          isAccept ? "badge-fresh" : isReject ? "badge-critical" : "badge-ai"
                        }`} style={{ fontSize: 11 }}>
                          {item.action}
                        </span>
                        <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
                          Bid #{item.bid_id}
                        </span>
                      </div>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0, lineHeight: 1.5 }}>
                        {item.details}
                      </p>
                    </div>

                    <span style={{ fontSize: 11.5, color: "var(--text-subtle)", whiteSpace: "nowrap" }}>
                      {new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 4: Confirmed Orders View ── */}
      {activeTab === "orders" && (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
        }}>
          {myOrders.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
              No confirmed orders yet. Once your AI agent closes an allocation, confirmed orders will appear here.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#faf9f5", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Order ID</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Quantity</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Agreed Price</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Total Value</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Status</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Logistics Transit</th>
                  </tr>
                </thead>
                <tbody>
                  {myOrders.map((order) => (
                    <tr key={order.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ padding: "14px 18px", fontWeight: 700, color: "var(--primary-deep)" }}>
                        #ORD-{order.id}
                      </td>
                      <td style={{ padding: "14px 18px", fontWeight: 600 }}>
                        {order.quantity} kg
                      </td>
                      <td style={{ padding: "14px 18px", fontWeight: 600 }}>
                        ₹{order.agreed_price}/kg
                      </td>
                      <td style={{ padding: "14px 18px", fontWeight: 700, color: "var(--primary-deep)" }}>
                        ₹{fmt(Math.round(order.gross_value || (order.agreed_price * order.quantity)))}
                      </td>
                      <td style={{ padding: "14px 18px" }}>
                        <span className="badge-clean badge-fresh">
                          {order.status}
                        </span>
                      </td>
                      <td style={{ padding: "14px 18px", fontSize: 12.5, color: "var(--text-secondary)" }}>
                        <Truck size={14} style={{ display: "inline", marginRight: 4 }} />
                        Express Vehicle #{order.vehicle_id || "Express-1"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Modal: Deploy AI Buying Agent & Autonomous Bidding ── */}
      {negotiationLot && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 640, padding: 0 }}>
            <div style={{
              padding: "18px 24px",
              borderBottom: "1px solid #e5e7eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "#faf9f5",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: "8px",
                  background: "#ecfdf5",
                  color: "#166534",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "1px solid #bbf7d0",
                }}>
                  <Zap size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary-deep)", margin: 0 }}>
                    Deploy AI Buying Agent
                  </h3>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    Negotiating for {negotiationLot.produce_type} (Lot #{negotiationLot.id})
                  </div>
                </div>
              </div>

              <button
                onClick={() => setNegotiationLot(null)}
                style={{ color: "#6b7280" }}
                disabled={negotiatingState === "running"}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 24, maxHeight: "80vh", overflowY: "auto" }}>
              {/* Produce Lot Summary Card */}
              <div style={{
                background: "#faf9f5",
                border: "1px solid var(--border)",
                borderRadius: "var(--r-md)",
                padding: "14px 16px",
                marginBottom: 20,
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 12,
              }}>
                <div>
                  <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>Listed Asking Price</span>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--primary-deep)" }}>
                    ₹{negotiationLot.asking_price}/kg
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>Available Surplus</span>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--primary-deep)" }}>
                    {fmt(negotiationLot.quantity_available)} kg
                  </div>
                </div>
                <div>
                  <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>Quality Grade</span>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--primary-deep)" }}>
                    Grade {negotiationLot.quality_grade}
                  </div>
                </div>
              </div>

              {/* Form (only shown if not completed) */}
              {negotiatingState !== "completed" && (
                <form onSubmit={handleStartNegotiation}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                      <div>
                        <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                          Required Quantity (kg) *
                        </label>
                        <input
                          type="number"
                          className="input-clean"
                          value={negotiationForm.requested_quantity}
                          onChange={(e) => setNegotiationForm({ ...negotiationForm, requested_quantity: e.target.value })}
                          disabled={negotiatingState === "running"}
                          required
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                          Max Price Ceiling (₹/kg) *
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          className="input-clean"
                          value={negotiationForm.max_price_per_kg}
                          onChange={(e) => setNegotiationForm({ ...negotiationForm, max_price_per_kg: e.target.value })}
                          disabled={negotiatingState === "running"}
                          required
                        />
                        <span style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                          Hard guardrail: Agent will NEVER pay above this limit.
                        </span>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                      <div>
                        <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                          Opening Target Price (₹/kg)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          className="input-clean"
                          value={negotiationForm.target_price_per_kg}
                          onChange={(e) => setNegotiationForm({ ...negotiationForm, target_price_per_kg: e.target.value })}
                          disabled={negotiatingState === "running"}
                          placeholder="Opening offer"
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                          Delivery Location *
                        </label>
                        <input
                          className="input-clean"
                          value={negotiationForm.delivery_location}
                          onChange={(e) => setNegotiationForm({ ...negotiationForm, delivery_location: e.target.value })}
                          disabled={negotiatingState === "running"}
                          placeholder="e.g. Mumbai Kitchen"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                        Logistics Preference
                      </label>
                      <select
                        className="input-clean"
                        value={negotiationForm.delivery_preference}
                        onChange={(e) => setNegotiationForm({ ...negotiationForm, delivery_preference: e.target.value })}
                        disabled={negotiatingState === "running"}
                      >
                        <option value="delivery">Express Cold-Chain Delivery</option>
                        <option value="pickup">Self Yard Pickup</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      className="btn-ai"
                      style={{ padding: "12px", fontSize: 15, marginTop: 4 }}
                      disabled={negotiatingState === "running"}
                    >
                      {negotiatingState === "running" ? (
                        <span>🤖 AI AGENTS NEGOTIATING IN REAL-TIME...</span>
                      ) : (
                        <span>⚡ DEPLOY AUTONOMOUS BUYING AGENT</span>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* Live Timeline Display */}
              {(negotiatingState === "running" || negotiatingState === "completed") && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 12 }}>
                    Agentic Negotiation Timeline
                  </div>

                  <div style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    maxHeight: 260,
                    overflowY: "auto",
                    paddingRight: 4,
                  }}>
                    {displayedRounds.map((step, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "10px 14px",
                          borderRadius: "var(--r-md)",
                          fontSize: 12.5,
                          background: step.role === "buyer_agent" ? "#f0fdf4" : step.role === "seller_agent" ? "#faf5ff" : "#fef3c7",
                          border: `1px solid ${step.role === "buyer_agent" ? "#bbf7d0" : step.role === "seller_agent" ? "#e9d5ff" : "#fde68a"}`,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 3 }}>
                          <strong style={{ color: step.role === "buyer_agent" ? "#166534" : step.role === "seller_agent" ? "#6b21a8" : "#92400e" }}>
                            {step.actor}
                          </strong>
                          <span style={{ fontWeight: 700 }}>
                            {step.price ? `₹${step.price}/kg` : ""}
                          </span>
                        </div>
                        <div style={{ color: "var(--text-secondary)", lineHeight: 1.4 }}>
                          {step.message}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Final Outcome Banner */}
                  {negotiationResult && negotiatingState === "completed" && (
                    <div style={{
                      marginTop: 18,
                      padding: "16px 20px",
                      borderRadius: "var(--r-lg)",
                      background: negotiationResult.deal_reached ? "#ecfdf5" : "#fffbeb",
                      border: `2px solid ${negotiationResult.deal_reached ? "#10b981" : "#f59e0b"}`,
                      textAlign: "center",
                    }}>
                      {negotiationResult.deal_reached ? (
                        <div>
                          <div style={{ fontSize: 18, fontWeight: 800, color: "#065f46", marginBottom: 4 }}>
                            🎉 DEAL REACHED & CONFIRMED!
                          </div>
                          <p style={{ fontSize: 13.5, color: "#047857", marginBottom: 12 }}>
                            Agreed at <strong>₹{negotiationResult.agreed_price}/kg</strong> for {negotiationResult.agreed_quantity}kg!
                            Order <strong>#ORD-{negotiationResult.order?.id}</strong> created and cold-chain vehicle allocated.
                          </p>
                          <button
                            className="btn-primary"
                            style={{ padding: "8px 18px", fontSize: 13 }}
                            onClick={() => {
                              setNegotiationLot(null);
                              setActiveTab("orders");
                            }}
                          >
                            View Confirmed Order
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div style={{ fontSize: 17, fontWeight: 800, color: "#92400e", marginBottom: 4 }}>
                            ⚠️ Deal Protected by Seller Reserve Floor
                          </div>
                          <p style={{ fontSize: 13.5, color: "#b45309", marginBottom: 12 }}>
                            Your maximum budget ceiling was below the seller's protected reserve floor price. No transaction occurred.
                          </p>
                          <button
                            className="btn-secondary"
                            style={{ padding: "8px 18px", fontSize: 13 }}
                            onClick={() => setNegotiationLot(null)}
                          >
                            Back to Marketplace
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            {negotiatingState !== "completed" && (
              <div style={{ padding: "14px 24px", borderTop: "1px solid #e5e7eb", display: "flex", justifyContent: "flex-end", background: "#faf9f5" }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setNegotiationLot(null)}
                  disabled={negotiatingState === "running"}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
