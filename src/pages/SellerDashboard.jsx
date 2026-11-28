import { useEffect, useState, useCallback } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { parseApiDate } from "../utils/date";
import {
  Store,
  Plus,
  Boxes,
  Clock,
  TrendingUp,
  Truck,
  MapPin,
  X,
  Gavel,
  Check,
  Ban,
  PauseCircle,
  PlayCircle,
  Eye,
} from "lucide-react";

const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n ?? "—");
const fmtInr = (n) => `₹${fmt(Math.round(n ?? 0))}`;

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

export default function SellerDashboard() {
  const { sellerUser, openLogin } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("listings"); // "listings" | "bids" | "orders"
  const [batches, setBatches] = useState([]);
  const [incomingBids, setIncomingBids] = useState([]);
  const [orders, setOrders] = useState([]);
  const [buyersMap, setBuyersMap] = useState({});

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewBidsBatch, setViewBidsBatch] = useState(null);
  const [counterModalBid, setCounterModalBid] = useState(null);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterNotes, setCounterNotes] = useState("");
  const [rejectModalBid, setRejectModalBid] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  // New Produce Form State
  const [form, setForm] = useState({
    produce_type: "Tomatoes",
    category: "Vegetables",
    quantity_available: "500",
    quality_grade: "A",
    asking_price: "25",
    min_acceptable_price: "20",
    auto_accept_bids: true,
    auto_counter_bids: true,
    shelf_life_hours: "36",
    min_sale_quantity: "25",
    pickup_location: "Nashik Mandi Yard 4",
    description: "Fresh harvest grade A farm produce ready for immediate dispatch.",
  });

  const loadData = useCallback(async () => {
    if (!sellerUser) return;
    try {
      const supplierId = sellerUser.supplier_id || sellerUser.id;
      const [allBatches, myBids, allOrders, allBuyers] = await Promise.all([
        api.inventory(),
        api.sellerIncomingBids(supplierId).catch(() => []),
        api.orders().catch(() => []),
        api.buyers().catch(() => []),
      ]);

      const bMap = {};
      (allBuyers || []).forEach((b) => {
        bMap[b.id] = b;
      });
      setBuyersMap(bMap);

      // Filter listings for this seller
      const myBatches = (allBatches || []).filter((b) => b.supplier_id === supplierId);
      setBatches(myBatches);
      setIncomingBids(myBids || []);

      const myOrders = (allOrders || []).filter((o) => o.supplier_id === supplierId);
      setOrders(myOrders);
    } catch (err) {
      toast(err.message || "Failed to load seller data", "error");
    }
  }, [sellerUser, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Create Produce Listing
  const handleCreateListing = async (e) => {
    e.preventDefault();
    if (!sellerUser) return;
    const supplierId = sellerUser.supplier_id || sellerUser.id;

    const qty = Number(form.quantity_available);
    const askPrice = Number(form.asking_price);
    const minPrice = Number(form.min_acceptable_price);

    if (askPrice <= 0 || minPrice <= 0) {
      toast("Prices must be greater than zero", "error");
      return;
    }
    if (minPrice > askPrice) {
      toast("Minimum acceptable price cannot exceed asking price", "error");
      return;
    }

    const usableUntil = new Date(Date.now() + Number(form.shelf_life_hours || 24) * 36e5).toISOString();

    setActionLoading("create-listing");
    try {
      await api.createInventory({
        supplier_id: supplierId,
        produce_type: form.produce_type,
        category: form.category,
        quantity_available: qty,
        quality_grade: form.quality_grade,
        asking_price: askPrice,
        min_acceptable_price: minPrice,
        auto_accept_bids: form.auto_accept_bids,
        auto_counter_bids: form.auto_counter_bids,
        usable_until: usableUntil,
        min_sale_quantity: Number(form.min_sale_quantity || 10),
        pickup_location: form.pickup_location || sellerUser.location,
        description: form.description,
      });

      toast(`✅ Listed ${qty}kg of ${form.produce_type} successfully!`, "success");
      setShowAddModal(false);
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to create listing", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Toggle Pause Listing
  const handleTogglePause = async (batch) => {
    const isPaused = batch.status === "paused";
    setActionLoading(`toggle-${batch.id}`);
    try {
      if (isPaused) {
        await api.resumeInventory(batch.id);
        toast(`▶ Resumed listing for ${batch.produce_type}`, "success");
      } else {
        await api.pauseInventory(batch.id);
        toast(`⏸ Paused listing for ${batch.produce_type}`, "info");
      }
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to update listing status", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Accept Bid
  const handleAcceptBid = async (bidId) => {
    setActionLoading(`accept-${bidId}`);
    try {
      const order = await api.acceptBid(bidId);
      toast(`🎉 Bid accepted! Order #ORD-${order.id} confirmed and vehicle dispatched.`, "success");
      if (viewBidsBatch) setViewBidsBatch(null);
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to accept bid", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Counter Bid
  const handleCounterBid = async (e) => {
    e.preventDefault();
    if (!counterModalBid) return;
    const price = Number(counterPrice);
    if (!price || price <= 0) {
      toast("Please enter a valid counter price", "error");
      return;
    }

    setActionLoading("counter-submit");
    try {
      await api.counterBid(counterModalBid.id, {
        counter_price_per_kg: price,
        counter_notes: counterNotes || undefined,
      });
      toast(`📤 Counteroffer of ₹${price}/kg sent to buyer.`, "success");
      setCounterModalBid(null);
      setCounterPrice("");
      setCounterNotes("");
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to counter bid", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Reject Bid
  const handleRejectBid = async (e) => {
    e.preventDefault();
    if (!rejectModalBid) return;
    setActionLoading("reject-submit");
    try {
      await api.rejectBid(rejectModalBid.id, {
        reason: rejectReason || "Price below seller expectations.",
      });
      toast("Bid rejected.", "info");
      setRejectModalBid(null);
      setRejectReason("");
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to reject bid", "error");
    } finally {
      setActionLoading(null);
    }
  };

  if (!sellerUser) {
    return (
      <div style={{
        background: "#ffffff",
        border: "1px solid var(--border)",
        borderRadius: "var(--r-xl)",
        padding: "48px 32px",
        textAlign: "center",
        maxWidth: 540,
        margin: "40px auto",
        boxShadow: "var(--shadow-card)",
      }}>
        <div style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: "var(--sage-bg)",
          color: "var(--primary)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 16px",
        }}>
          <Store size={28} />
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 8 }}>
          Farmer & Supplier Portal
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 24, lineHeight: 1.5 }}>
          Sign in to list surplus produce, manage reserve price floors, and monitor autonomous AI bidding negotiations.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
          <button
            className="btn-primary"
            onClick={() => openLogin("login", "seller")}
          >
            Sign In as Farmer / Supplier
          </button>
          <button
            className="btn-secondary"
            onClick={() => openLogin("demo", "seller")}
          >
            Try Demo Account
          </button>
        </div>
      </div>
    );
  }

  // Calculate Metrics
  const activeBatches = batches.filter((b) => b.status === "available");
  const totalAvailableKg = activeBatches.reduce((acc, b) => acc + (b.quantity_available || 0), 0);
  const pendingBids = incomingBids.filter((b) => ["pending", "under_review", "countered", "negotiating"].includes(b.status));
  const completedOrders = orders.filter((o) => o.status === "confirmed" || o.status === "delivered");
  const totalRevenueRecovered = orders.reduce((acc, o) => acc + (o.supplier_proceeds || o.gross_value || 0), 0);

  return (
    <div style={{ paddingBottom: 48 }}>
      {/* ── Top Header Banner ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 28,
        flexWrap: "wrap",
        gap: 16,
      }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--primary-deep)" }}>
              Seller Portal
            </h1>
            <span className="badge-clean badge-fresh" style={{ fontWeight: 700 }}>
              🌾 {sellerUser.name}
            </span>
          </div>
          <p style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
            {sellerUser.location || "Nashik Agricultural Market"} · Verified Supplier
          </p>
        </div>

        <button
          className="btn-primary"
          style={{ padding: "12px 24px", fontSize: 15 }}
          onClick={() => setShowAddModal(true)}
        >
          <Plus size={18} />
          <span>+ List Produce</span>
        </button>
      </div>

      {/* ── Exactly 3 Summary Cards ── */}
      <div className="grid-3-col" style={{ marginBottom: 32 }}>
        {/* Card 1: Active Listings */}
        <div className="stat-metric-card">
          <div className="stat-icon-box green">
            <Boxes size={26} />
          </div>
          <div>
            <span style={{ fontSize: 13, color: "var(--text-subtle)", fontWeight: 600 }}>
              Active Produce Listings
            </span>
            <div style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginTop: 2 }}>
              {activeBatches.length} lots
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
              {fmt(Math.round(totalAvailableKg))} kg available for sale
            </div>
          </div>
        </div>

        {/* Card 2: Incoming Bids */}
        <div className="stat-metric-card">
          <div className="stat-icon-box sage">
            <Gavel size={26} />
          </div>
          <div>
            <span style={{ fontSize: 13, color: "var(--text-subtle)", fontWeight: 600 }}>
              Incoming Bids & AI Offers
            </span>
            <div style={{ fontSize: 24, fontWeight: 800, color: "var(--primary-deep)", marginTop: 2 }}>
              {pendingBids.length} active
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
              {incomingBids.length} total bids received
            </div>
          </div>
        </div>

        {/* Card 3: Recovered Revenue */}
        <div className="stat-metric-card">
          <div className="stat-icon-box green">
            <TrendingUp size={26} />
          </div>
          <div>
            <span style={{ fontSize: 13, color: "var(--text-subtle)", fontWeight: 600 }}>
              Successful Deals & Revenue
            </span>
            <div style={{ fontSize: 24, fontWeight: 800, color: "#166534", marginTop: 2 }}>
              {fmtInr(totalRevenueRecovered)}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 2 }}>
              {completedOrders.length} confirmed orders
            </div>
          </div>
        </div>
      </div>

      {/* ── Sub Navigation Tabs ── */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        marginBottom: 24,
        borderBottom: "1px solid var(--border)",
        paddingBottom: 12,
      }}>
        <button
          onClick={() => setActiveTab("listings")}
          style={{
            padding: "8px 18px",
            borderRadius: "var(--r-md)",
            fontSize: 14,
            fontWeight: activeTab === "listings" ? 700 : 500,
            background: activeTab === "listings" ? "var(--primary)" : "transparent",
            color: activeTab === "listings" ? "#ffffff" : "var(--text-secondary)",
            cursor: "pointer",
          }}
        >
          My Listings ({batches.length})
        </button>
        <button
          onClick={() => setActiveTab("bids")}
          style={{
            padding: "8px 18px",
            borderRadius: "var(--r-md)",
            fontSize: 14,
            fontWeight: activeTab === "bids" ? 700 : 500,
            background: activeTab === "bids" ? "var(--primary)" : "transparent",
            color: activeTab === "bids" ? "#ffffff" : "var(--text-secondary)",
            cursor: "pointer",
          }}
        >
          Incoming Bids ({incomingBids.length})
        </button>
        <button
          onClick={() => setActiveTab("orders")}
          style={{
            padding: "8px 18px",
            borderRadius: "var(--r-md)",
            fontSize: 14,
            fontWeight: activeTab === "orders" ? 700 : 500,
            background: activeTab === "orders" ? "var(--primary)" : "transparent",
            color: activeTab === "orders" ? "#ffffff" : "var(--text-secondary)",
            cursor: "pointer",
          }}
        >
          Confirmed Orders ({orders.length})
        </button>
      </div>

      {/* ── Tab 1: My Listings View ── */}
      {activeTab === "listings" && (
        <div>
          {batches.length === 0 ? (
            <div style={{
              background: "#ffffff",
              border: "1px solid var(--border)",
              borderRadius: "var(--r-lg)",
              padding: "48px 24px",
              textAlign: "center",
            }}>
              <Boxes size={42} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
              <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)", marginBottom: 6 }}>
                No produce listings yet
              </h3>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 20 }}>
                List your first harvest lot with protected price floors to start receiving bids.
              </p>
              <button className="btn-primary" onClick={() => setShowAddModal(true)}>
                <Plus size={16} /> List Your First Batch
              </button>
            </div>
          ) : (
            <div className="grid-cards">
              {batches.map((batch) => {
                const hours = hoursLeft(batch.usable_until);
                const badge = freshnessBadge(hours);
                const isPaused = batch.status === "paused";
                const batchBids = incomingBids.filter((b) => b.listing_id === batch.id);

                return (
                  <div
                    key={batch.id}
                    className="marketplace-card"
                    style={{
                      padding: "22px 20px",
                      opacity: isPaused ? 0.75 : 1,
                    }}
                  >
                    {/* Header: Produce & Badges */}
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)" }}>
                            {batch.produce_type}
                          </h3>
                          <span className="badge-clean badge-gray" style={{ fontSize: 11 }}>
                            Grade {batch.quality_grade}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
                          {batch.category} · Lot #{batch.id}
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                        <span className={`badge-clean ${badge.cls}`}>
                          <Clock size={12} /> {badge.label}
                        </span>
                        {isPaused && (
                          <span className="badge-clean badge-urgent" style={{ fontSize: 10 }}>
                            Paused
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stock & Pricing Details */}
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
                          Available Stock
                        </span>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-deep)" }}>
                          {fmt(batch.quantity_available)} {batch.unit || "kg"}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                          Asking Price
                        </span>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-deep)" }}>
                          ₹{batch.asking_price}/kg
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                          Reserve Floor
                        </span>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--primary)" }}>
                          ₹{batch.min_acceptable_price}/kg
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: 11, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                          Bids Received
                        </span>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--primary-deep)" }}>
                          {batchBids.length} bids
                        </div>
                      </div>
                    </div>

                    {/* Location */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 16 }}>
                      <MapPin size={14} color="var(--primary)" />
                      <span>{batch.pickup_location || "Mandi Yard"}</span>
                    </div>

                    {/* Actions */}
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className="btn-secondary"
                        style={{ flex: 1, padding: "8px 12px", fontSize: 13 }}
                        onClick={() => setViewBidsBatch(batch)}
                      >
                        <Eye size={14} /> View Bids ({batchBids.length})
                      </button>

                      <button
                        className="btn-secondary"
                        style={{ padding: "8px 12px", fontSize: 13 }}
                        title={isPaused ? "Resume receiving bids" : "Pause receiving bids"}
                        onClick={() => handleTogglePause(batch)}
                        disabled={actionLoading === `toggle-${batch.id}`}
                      >
                        {isPaused ? <PlayCircle size={15} color="#10b981" /> : <PauseCircle size={15} color="#f59e0b" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: Incoming Bids View ── */}
      {activeTab === "bids" && (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
        }}>
          {incomingBids.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
              No incoming bids currently. Bids placed by buyers or their AI agents will appear here in real-time.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#faf9f5", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Produce</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Buyer</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Requested Qty</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Offer Price</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Status</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {incomingBids.map((bid) => {
                    const buyer = buyersMap[bid.buyer_id];
                    const isPending = ["pending", "under_review", "countered", "negotiating"].includes(bid.status);

                    return (
                      <tr key={bid.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                        <td style={{ padding: "14px 18px", fontWeight: 600, color: "var(--primary-deep)" }}>
                          Lot #{bid.listing_id}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <div style={{ fontWeight: 600 }}>{buyer?.name || `Buyer #${bid.buyer_id}`}</div>
                          <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{buyer?.location || "Bulk Buyer"}</div>
                        </td>
                        <td style={{ padding: "14px 18px", fontWeight: 600 }}>
                          {bid.requested_quantity} kg
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <div style={{ fontWeight: 700, color: "var(--primary-deep)" }}>₹{bid.offered_price_per_kg}/kg</div>
                          <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                            Total: ₹{fmt(Math.round(bid.offered_price_per_kg * bid.requested_quantity))}
                          </div>
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <span className={`badge-clean ${
                            bid.status === "accepted" ? "badge-fresh" :
                            bid.status === "rejected" ? "badge-critical" :
                            bid.status === "negotiating" ? "badge-ai" : "badge-urgent"
                          }`}>
                            {bid.status}
                          </span>
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          {isPending && (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button
                                className="btn-primary"
                                style={{ padding: "6px 12px", fontSize: 12 }}
                                onClick={() => handleAcceptBid(bid.id)}
                                disabled={actionLoading === `accept-${bid.id}`}
                              >
                                <Check size={13} /> Accept
                              </button>
                              <button
                                className="btn-secondary"
                                style={{ padding: "6px 12px", fontSize: 12 }}
                                onClick={() => {
                                  setCounterModalBid(bid);
                                  setCounterPrice(bid.offered_price_per_kg ? (bid.offered_price_per_kg * 1.1).toFixed(1) : "");
                                }}
                              >
                                Counter
                              </button>
                              <button
                                className="btn-secondary"
                                style={{ padding: "6px 10px", fontSize: 12, color: "#dc2626" }}
                                onClick={() => setRejectModalBid(bid)}
                              >
                                <Ban size={13} />
                              </button>
                            </div>
                          )}
                          {bid.status === "accepted" && (
                            <span style={{ fontSize: 12.5, color: "#166534", fontWeight: 600 }}>
                              ✓ Order Created
                            </span>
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

      {/* ── Tab 3: Confirmed Orders View ── */}
      {activeTab === "orders" && (
        <div style={{
          background: "#ffffff",
          border: "1px solid var(--border)",
          borderRadius: "var(--r-lg)",
          overflow: "hidden",
        }}>
          {orders.length === 0 ? (
            <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-secondary)" }}>
              No confirmed orders yet. Once a bid is accepted, orders will appear here with cold-chain transit tracking.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#faf9f5", borderBottom: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Order ID</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Quantity</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Agreed Price</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Net Proceeds</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Status</th>
                    <th style={{ padding: "14px 18px", fontWeight: 600 }}>Vehicle</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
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
                      <td style={{ padding: "14px 18px", fontWeight: 700, color: "#166534" }}>
                        ₹{fmt(Math.round(order.supplier_proceeds || order.gross_value))}
                      </td>
                      <td style={{ padding: "14px 18px" }}>
                        <span className="badge-clean badge-fresh">
                          {order.status}
                        </span>
                      </td>
                      <td style={{ padding: "14px 18px", fontSize: 12.5, color: "var(--text-secondary)" }}>
                        <Truck size={14} style={{ display: "inline", marginRight: 4 }} />
                        Vehicle #{order.vehicle_id || "Express-1"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Modal: List Produce ── */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content-box" style={{ maxWidth: 580 }}>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Plus size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-deep)" }}>
                  List Surplus Produce
                </h3>
              </div>
              <button onClick={() => setShowAddModal(false)} style={{ color: "var(--text-muted)" }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateListing}>
              <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Produce Name
                    </label>
                    <input
                      className="input-clean"
                      value={form.produce_type}
                      onChange={(e) => setForm({ ...form, produce_type: e.target.value })}
                      placeholder="e.g. Tomatoes, Onions, Spinach"
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Category
                    </label>
                    <select
                      className="input-clean"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      <option value="Vegetables">Vegetables</option>
                      <option value="Fruits">Fruits</option>
                      <option value="Grains">Grains</option>
                      <option value="Herbs">Herbs</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Available Quantity (kg)
                    </label>
                    <input
                      type="number"
                      className="input-clean"
                      value={form.quantity_available}
                      onChange={(e) => setForm({ ...form, quantity_available: e.target.value })}
                      placeholder="500"
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Quality Grade
                    </label>
                    <select
                      className="input-clean"
                      value={form.quality_grade}
                      onChange={(e) => setForm({ ...form, quality_grade: e.target.value })}
                    >
                      <option value="A">Grade A (Premium)</option>
                      <option value="B">Grade B (Commercial / Processing)</option>
                      <option value="C">Grade C (Bulk / Institutional)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Asking Price (₹/kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      className="input-clean"
                      value={form.asking_price}
                      onChange={(e) => setForm({ ...form, asking_price: e.target.value })}
                      placeholder="25"
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Reserve Floor Price (₹/kg)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      className="input-clean"
                      value={form.min_acceptable_price}
                      onChange={(e) => setForm({ ...form, min_acceptable_price: e.target.value })}
                      placeholder="20"
                      required
                    />
                    <span style={{ fontSize: 11, color: "var(--text-subtle)" }}>
                      AI will NEVER accept bids below this floor.
                    </span>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Freshness Shelf Life (Hours)
                    </label>
                    <input
                      type="number"
                      className="input-clean"
                      value={form.shelf_life_hours}
                      onChange={(e) => setForm({ ...form, shelf_life_hours: e.target.value })}
                      placeholder="36"
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                      Pickup Location
                    </label>
                    <input
                      className="input-clean"
                      value={form.pickup_location}
                      onChange={(e) => setForm({ ...form, pickup_location: e.target.value })}
                      placeholder="e.g. Nashik Yard 4"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                    Description / Harvest Notes
                  </label>
                  <textarea
                    className="input-clean"
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Harvest details, temperature requirements..."
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={actionLoading === "create-listing"}
                >
                  {actionLoading === "create-listing" ? "Listing..." : "Confirm & List Batch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Counter Bid ── */}
      {counterModalBid && (
        <div className="modal-overlay">
          <div className="modal-content-box" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary-deep)" }}>
                Send Counteroffer
              </h3>
              <button onClick={() => setCounterModalBid(null)} style={{ color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCounterBid}>
              <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                  Buyer bid: <strong>₹{counterModalBid.offered_price_per_kg}/kg</strong> for {counterModalBid.requested_quantity}kg.
                </p>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                    Your Counter Price (₹/kg)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    className="input-clean"
                    value={counterPrice}
                    onChange={(e) => setCounterPrice(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                    Notes for Buyer (Optional)
                  </label>
                  <input
                    className="input-clean"
                    value={counterNotes}
                    onChange={(e) => setCounterNotes(e.target.value)}
                    placeholder="e.g. Includes crate packaging"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setCounterModalBid(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={actionLoading === "counter-submit"}>
                  Send Counter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Reject Bid ── */}
      {rejectModalBid && (
        <div className="modal-overlay">
          <div className="modal-content-box" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--primary-deep)" }}>
                Reject Bid
              </h3>
              <button onClick={() => setRejectModalBid(null)} style={{ color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRejectBid}>
              <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                  Are you sure you want to reject the bid of ₹{rejectModalBid.offered_price_per_kg}/kg?
                </p>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4, display: "block" }}>
                    Reason for rejection
                  </label>
                  <input
                    className="input-clean"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Offer below acceptable floor price"
                    required
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setRejectModalBid(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ background: "#dc2626" }} disabled={actionLoading === "reject-submit"}>
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
