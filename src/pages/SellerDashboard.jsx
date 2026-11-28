import { useEffect, useState, useCallback, useRef } from "react";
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
  AlertTriangle,
  RefreshCw,
  Sparkles,
  MapPin,
  Phone,
  X,
  Gavel,
  Check,
  Ban,
  PauseCircle,
  PlayCircle,
  Trash2,
  Edit3,
  User,
  History,
} from "lucide-react";

const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n ?? "—");
const fmtInr = (n) => `₹${fmt(Math.round(n ?? 0))}`;

function hoursLeft(until) {
  const expiry = parseApiDate(until);
  if (!expiry) return 0;
  return Math.max(0, (expiry - Date.now()) / 36e5);
}

function freshnessBadge(h) {
  if (h <= 0) return { cls: "badge-red", label: "Expired" };
  if (h <= 6) return { cls: "badge-red", label: `Critical: ${h.toFixed(1)}h left` };
  if (h <= 24) return { cls: "badge-orange", label: `Urgent: ${h.toFixed(1)}h left` };
  return { cls: "badge-lite-green", label: `Fresh: ${(h / 24).toFixed(1)}d left` };
}

export default function SellerDashboard({ onNavigate }) {
  const { sellerUser, openLogin, user } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "bids" | "inventory" | "orders" | "insights"
  const [batches, setBatches] = useState([]);
  const [incomingBids, setIncomingBids] = useState([]);
  const [orders, setOrders] = useState([]);
  const [buyersMap, setBuyersMap] = useState({});
  const [aiInsights, setAiInsights] = useState({ spoilage_risks: [], buyer_matches: [] });
  const [, setLoading] = useState(true);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [biddingHistoryBatch, setBiddingHistoryBatch] = useState(null);
  const [counterModalBid, setCounterModalBid] = useState(null);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterNotes, setCounterNotes] = useState("");
  const [rejectModalBid, setRejectModalBid] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  const prevBidsCountRef = useRef(null);

  // New Produce Listing Form State
  const [form, setForm] = useState({
    produce_type: "Tomatoes",
    category: "Vegetables",
    quantity_available: "500",
    quality_grade: "B",
    asking_price: "18",
    min_acceptable_price: "15",
    auto_accept_bids: true,
    auto_counter_bids: true,
    counter_price_threshold: "16.5",
    shelf_life_hours: "24",
    min_sale_quantity: "50",
    pickup_location: "",
    description: "",
  });

  const loadData = useCallback(async (isSilent = false) => {
    if (!sellerUser) return;
    try {
      const supplierId = sellerUser.supplier_id || sellerUser.id;
      const [allBatches, myBids, allOrders, allBuyers, insights] = await Promise.all([
        api.inventory(),
        api.sellerIncomingBids(supplierId),
        api.orders(),
        api.buyers(),
        api.sellerInsights(supplierId).catch(() => ({ spoilage_risks: [], buyer_matches: [] })),
      ]);

      const bMap = {};
      allBuyers.forEach((b) => {
        bMap[b.id] = b;
      });
      setBuyersMap(bMap);

      // Filter for this seller
      const myBatches = allBatches.filter((b) => b.supplier_id === supplierId);
      const myOrders = allOrders.filter((o) => o.supplier_id === supplierId);

      // Notify seller when a new bid arrives in real time
      if (prevBidsCountRef.current !== null && myBids.length > prevBidsCountRef.current) {
        const newest = myBids[0];
        const bName = bMap[newest.buyer_id]?.name || `Buyer #${newest.buyer_id}`;
        toast(`🔔 NEW BID RECEIVED! ${bName} offered ₹${newest.offered_price_per_kg}/kg for ${newest.requested_quantity}kg.`, "info");
      }
      prevBidsCountRef.current = myBids.length;

      setBatches(myBatches);
      setIncomingBids(myBids);
      setOrders(myOrders);
      setAiInsights(insights);

      if (!form.pickup_location && sellerUser.location) {
        setForm((prev) => ({ ...prev, pickup_location: sellerUser.location }));
      }
    } catch (err) {
      if (!isSilent) toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [sellerUser, toast, form.pickup_location]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      loadData(true);
    }, 3500);
    return () => clearInterval(interval);
  }, [loadData]);

  // Handle Create Listing
  const handleCreateSurplus = async (e) => {
    e.preventDefault();
    if (!sellerUser) return;
    setActionLoading("create-listing");
    try {
      const hours = Number(form.shelf_life_hours) || 24;
      const usableUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();

      await api.createInventory({
        supplier_id: sellerUser.supplier_id || sellerUser.id,
        produce_type: form.produce_type,
        category: form.category,
        quantity_available: Number(form.quantity_available),
        quality_grade: form.quality_grade,
        asking_price: Number(form.asking_price),
        min_acceptable_price: Number(form.min_acceptable_price),
        auto_accept_bids: Boolean(form.auto_accept_bids),
        auto_counter_bids: Boolean(form.auto_counter_bids),
        counter_price_threshold: form.counter_price_threshold ? Number(form.counter_price_threshold) : undefined,
        usable_until: usableUntil,
        min_sale_quantity: Number(form.min_sale_quantity),
        pickup_location: form.pickup_location || sellerUser.location,
        description: form.description,
        unit: "kg",
      });

      toast(`✅ Listed ${form.quantity_available} kg of ${form.produce_type}! AI Bidding & Matching Mesh Active.`, "success");
      setShowAddModal(false);
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to list surplus", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Handle Edit Listing
  const handleUpdateListing = async (e) => {
    e.preventDefault();
    if (!editingBatch) return;
    setActionLoading("update-" + editingBatch.id);
    try {
      await api.updateInventory(editingBatch.id, {
        produce_type: editingBatch.produce_type,
        category: editingBatch.category,
        quantity_available: Number(editingBatch.quantity_available),
        asking_price: Number(editingBatch.asking_price),
        min_acceptable_price: Number(editingBatch.min_acceptable_price),
        auto_accept_bids: Boolean(editingBatch.auto_accept_bids),
        auto_counter_bids: Boolean(editingBatch.auto_counter_bids),
        counter_price_threshold: editingBatch.counter_price_threshold ? Number(editingBatch.counter_price_threshold) : undefined,
        min_sale_quantity: Number(editingBatch.min_sale_quantity),
        pickup_location: editingBatch.pickup_location,
        description: editingBatch.description,
      });
      toast(`Listing #${editingBatch.id} updated successfully!`, "success");
      setEditingBatch(null);
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Listing Pause / Activate / Close / Delete
  const handleToggleListingStatus = async (batchId, currentStatus) => {
    try {
      if (currentStatus === "paused") {
        await api.activateListing(batchId);
        toast(`Listing #${batchId} resumed and active for bids`, "success");
      } else {
        await api.pauseListing(batchId);
        toast(`Listing #${batchId} paused from receiving new bids`, "info");
      }
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const handleCloseListing = async (batchId) => {
    if (!window.confirm(`Close listing #${batchId}? It will no longer be visible to buyers.`)) return;
    try {
      await api.closeListing(batchId);
      toast(`Listing #${batchId} closed`, "info");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const handleDeleteListing = async (batchId) => {
    if (!window.confirm(`Permanently remove listing #${batchId}?`)) return;
    try {
      await api.deleteListing(batchId);
      toast(`Listing #${batchId} removed`, "success");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  // Bid Actions
  const handleAcceptBid = async (bidId) => {
    setActionLoading("accept-" + bidId);
    try {
      const order = await api.acceptBid(bidId);
      toast(`🎉 Bid #${bidId} accepted! Order #${order.id} confirmed and vehicle allocated.`, "success");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenCounterModal = (bid) => {
    setCounterModalBid(bid);
    const batch = batches.find((b) => b.id === bid.listing_id);
    const floor = batch?.min_acceptable_price || bid.offered_price_per_kg;
    const asking = batch?.asking_price || bid.offered_price_per_kg;
    const mid = Math.round(((bid.offered_price_per_kg + asking) / 2) * 10) / 10;
    setCounterPrice(Math.max(floor, mid).toString());
    setCounterNotes(`Offer of ₹${bid.offered_price_per_kg}/kg is low. Counteroffer proposed at ₹${Math.max(floor, mid)}/kg for immediate dispatch.`);
  };

  const handleSendCounter = async (e) => {
    e.preventDefault();
    if (!counterModalBid) return;
    const priceNum = Number(counterPrice);
    if (!priceNum || priceNum <= 0) {
      toast("Please enter a valid counter price", "error");
      return;
    }
    setActionLoading("counter-" + counterModalBid.id);
    try {
      await api.counterBid(counterModalBid.id, {
        counter_price_per_kg: priceNum,
        counter_notes: counterNotes,
      });
      toast(`Counteroffer of ₹${priceNum}/kg sent to buyer!`, "success");
      setCounterModalBid(null);
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectBid = async (e) => {
    e.preventDefault();
    if (!rejectModalBid) return;
    setActionLoading("reject-" + rejectModalBid.id);
    try {
      await api.rejectBid(rejectModalBid.id, { reason: rejectReason || "Price below viable farm production cost" });
      toast(`Bid #${rejectModalBid.id} rejected`, "info");
      setRejectModalBid(null);
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleAdvanceOrderStatus = async (orderId, nextStatus) => {
    try {
      await api.advanceOrder(orderId, nextStatus);
      toast(`Order #${orderId} advanced to ${nextStatus}`, "success");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  // Metrics
  const totalListedKg = batches.reduce((acc, b) => acc + (b.quantity_available || 0) + (b.quantity_reserved || 0), 0);
  const totalAvailableKg = batches.reduce((acc, b) => acc + (b.status === "available" ? b.quantity_available || 0 : 0), 0);
  const totalProceeds = orders.reduce((acc, o) => acc + (o.supplier_proceeds || 0), 0);
  const pendingBids = incomingBids.filter((b) => b.status === "pending" || b.status === "under_review");
  const acceptedBids = incomingBids.filter((b) => b.status === "accepted");
  const completedOrders = orders.filter((o) => o.status === "delivered");
  const urgentBatches = batches.filter((b) => b.status === "available" && hoursLeft(b.usable_until) <= 24);

  if (!sellerUser) {
    return (
      <div className="glass-card" style={{ padding: 48, textAlign: "center", maxWidth: 540, margin: "40px auto" }}>
        <Store size={48} style={{ color: "var(--lite-green)", margin: "0 auto 16px auto" }} />
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 24, marginBottom: 8, color: "var(--cream)" }}>
          Farmer & Supplier Portal
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 24 }}>
          {user && user.role === "buyer" ? (
            <>
              You are currently signed in as <strong>{user.name}</strong> (Commercial Buyer). To list farm surplus and manage bids, please switch to a seller account or navigate back to the Buyer Portal.
            </>
          ) : (
            <>
              Please sign in or register your farm/supplier account to list surplus harvest, configure automated price floors, and review live buyer bids.
            </>
          )}
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={() => openLogin("login", "seller")}>
            {user && user.role === "buyer" ? "Switch to Seller Account" : "Sign In as Seller"}
          </button>
          <button className="btn btn-ghost" onClick={() => openLogin("signup", "seller")}>
            Register Farm Profile
          </button>
          {user && user.role === "buyer" && onNavigate && (
            <button
              className="btn btn-ghost"
              style={{ border: "1px solid var(--burgundy)", color: "var(--burgundy)" }}
              onClick={() => onNavigate("buyer")}
            >
              Go to Buyer Portal
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="seller-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* ── Seller Identity Banner ── */}
      <div
        className="glass-card"
        style={{
          padding: "20px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          border: "1px solid var(--lite-green-border)",
          background: "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(240,250,244,0.85) 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: "var(--r-md)",
              background: "var(--lite-green-dim)",
              color: "var(--lite-green)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Store size={26} />
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontFamily: "var(--font-display)", color: "var(--cream)" }}>
                {sellerUser.name}
              </h2>
              <span className="badge badge-lite-green" style={{ fontSize: 11 }}>
                Verified Producer
              </span>
            </div>
            <div style={{ display: "flex", gap: 14, fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <MapPin size={13} /> {sellerUser.location}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Phone size={13} /> {sellerUser.contact || "Active Contact"}
              </span>
              {user && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--lite-green)" }}>
                  <User size={13} /> {user.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button
            className="btn btn-primary"
            style={{
              background: "var(--lite-green)",
              borderColor: "var(--lite-green-border)",
              boxShadow: "0 4px 14px var(--lite-green-dim)",
            }}
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} />
            <span>List Surplus Produce</span>
          </button>
          <button className="btn btn-ghost" onClick={() => loadData()} title="Refresh live data">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div
        style={{
          display: "flex",
          gap: 8,
          borderBottom: "1px solid var(--border-subtle)",
          paddingBottom: 4,
          overflowX: "auto",
        }}
      >
        <button
          className={`btn btn-sm ${activeTab === "overview" ? "btn-primary" : "btn-ghost"}`}
          style={{ borderRadius: 20, padding: "6px 16px" }}
          onClick={() => setActiveTab("overview")}
        >
          <TrendingUp size={14} />
          <span>Overview</span>
        </button>
        <button
          className={`btn btn-sm ${activeTab === "bids" ? "btn-primary" : "btn-ghost"}`}
          style={{ borderRadius: 20, padding: "6px 16px" }}
          onClick={() => setActiveTab("bids")}
        >
          <Gavel size={14} />
          <span>Automated Bidding Hub</span>
          {pendingBids.length > 0 && (
            <span className="badge badge-orange" style={{ fontSize: 10, padding: "1px 6px", marginLeft: 4 }}>
              {pendingBids.length}
            </span>
          )}
        </button>
        <button
          className={`btn btn-sm ${activeTab === "inventory" ? "btn-primary" : "btn-ghost"}`}
          style={{ borderRadius: 20, padding: "6px 16px" }}
          onClick={() => setActiveTab("inventory")}
        >
          <Boxes size={14} />
          <span>My Produce Listings ({batches.length})</span>
        </button>
        <button
          className={`btn btn-sm ${activeTab === "orders" ? "btn-primary" : "btn-ghost"}`}
          style={{ borderRadius: 20, padding: "6px 16px" }}
          onClick={() => setActiveTab("orders")}
        >
          <Truck size={14} />
          <span>Orders & Dispatches ({orders.length})</span>
        </button>
        <button
          className={`btn btn-sm ${activeTab === "insights" ? "btn-primary" : "btn-ghost"}`}
          style={{ borderRadius: 20, padding: "6px 16px" }}
          onClick={() => setActiveTab("insights")}
        >
          <Sparkles size={14} />
          <span>AI Pricing Insights</span>
          {aiInsights.spoilage_risks.length > 0 && (
            <span className="badge badge-red" style={{ fontSize: 10, padding: "1px 6px", marginLeft: 4 }}>
              {aiInsights.spoilage_risks.length} at risk
            </span>
          )}
        </button>
      </div>

      {/* ── TAB 1: OVERVIEW & KPIS ── */}
      {activeTab === "overview" && (
        <>
          <div className="metrics-grid">
            <div className="metric-card glass-card">
              <div className="metric-header">
                <span className="metric-label">Available Surplus</span>
                <Boxes size={16} style={{ color: "var(--lite-green)" }} />
              </div>
              <div className="metric-val">{fmt(totalAvailableKg)} kg</div>
              <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                From {batches.length} active lot(s) ({fmt(totalListedKg)} kg total listed)
              </div>
            </div>

            <div className="metric-card glass-card">
              <div className="metric-header">
                <span className="metric-label">Pending Buyer Bids</span>
                <Gavel size={16} style={{ color: "var(--dusty-pink)" }} />
              </div>
              <div className="metric-val" style={{ color: pendingBids.length > 0 ? "var(--dusty-pink)" : undefined }}>
                {pendingBids.length}
              </div>
              <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                {acceptedBids.length} bid(s) accepted & closed
              </div>
            </div>

            <div className="metric-card glass-card">
              <div className="metric-header">
                <span className="metric-label">Revenue Generated</span>
                <TrendingUp size={16} style={{ color: "var(--lite-green)" }} />
              </div>
              <div className="metric-val">{fmtInr(totalProceeds)}</div>
              <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                {completedOrders.length} delivered of {orders.length} orders processed
              </div>
            </div>

            <div className="metric-card glass-card">
              <div className="metric-header">
                <span className="metric-label">Urgent Freshness (&lt;24h)</span>
                <Clock size={16} style={{ color: urgentBatches.length > 0 ? "#dc2626" : "var(--lite-green)" }} />
              </div>
              <div className="metric-val" style={{ color: urgentBatches.length > 0 ? "#dc2626" : undefined }}>
                {urgentBatches.length} lot(s)
              </div>
              <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
                {urgentBatches.reduce((a, b) => a + b.quantity_available, 0)} kg at risk
              </div>
            </div>
          </div>

          {/* Quick AI Spoilage Warning Alert Banner */}
          {aiInsights.spoilage_risks.length > 0 && (
            <div
              className="glass-card"
              style={{
                padding: "16px 20px",
                border: "1.5px solid rgba(220, 38, 38, 0.4)",
                background: "linear-gradient(135deg, rgba(254, 242, 242, 0.95) 0%, rgba(255, 255, 255, 0.9) 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: "rgba(220, 38, 38, 0.12)",
                    color: "#dc2626",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <strong style={{ color: "#991b1b", fontSize: 14 }}>
                    AI Spoilage Alert: {aiInsights.spoilage_risks.length} surplus lot(s) approaching freshness deadline
                  </strong>
                  <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                    {aiInsights.spoilage_risks[0].reason}
                  </p>
                </div>
              </div>
              <button
                className="btn btn-sm"
                style={{ background: "#dc2626", color: "#fff", borderColor: "#dc2626" }}
                onClick={() => setActiveTab("insights")}
              >
                Review Urgency Discounts &rarr;
              </button>
            </div>
          )}

          {/* Recent Incoming Bids Snippet */}
          <div className="glass-card" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Gavel size={18} style={{ color: "var(--lite-green)" }} />
                <h3 style={{ margin: 0, fontSize: 16 }}>Latest Incoming Bids</h3>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={() => setActiveTab("bids")}>
                View All Bids ({incomingBids.length}) &rarr;
              </button>
            </div>

            {incomingBids.length === 0 ? (
              <div style={{ textAlign: "center", padding: "28px 0", color: "var(--text-subtle)", fontSize: 13.5 }}>
                No bids placed yet. Your listings are active on the buyer marketplace.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {incomingBids.slice(0, 3).map((b) => {
                  const batch = batches.find((x) => x.id === b.listing_id);
                  const buyer = buyersMap[b.buyer_id];
                  return (
                    <div
                      key={b.id}
                      className="glass-card"
                      style={{
                        padding: "12px 16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 12,
                        background: b.status === "pending" ? "rgba(240, 246, 242, 0.6)" : "var(--bg-card)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>
                            {buyer?.name || `Buyer #${b.buyer_id}`}
                          </span>
                          <span className={`badge ${b.status === "accepted" ? "badge-lite-green" : b.status === "countered" ? "badge-orange" : b.status === "rejected" ? "badge-red" : "badge-dusty-pink"}`}>
                            {b.status.toUpperCase()}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 2 }}>
                          Offered: <strong>₹{b.offered_price_per_kg}/kg</strong> for <strong>{b.requested_quantity}kg</strong> {batch?.produce_type || "produce"} (Total: ₹{fmt(b.total_offer_value)})
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        {b.status === "pending" && (
                          <>
                            <button
                              className="btn btn-sm btn-primary"
                              style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)", padding: "4px 12px" }}
                              onClick={() => handleAcceptBid(b.id)}
                              disabled={actionLoading === "accept-" + b.id}
                            >
                              <Check size={13} />
                              <span>Accept</span>
                            </button>
                            <button
                              className="btn btn-sm btn-ghost"
                              style={{ padding: "4px 10px" }}
                              onClick={() => handleOpenCounterModal(b)}
                            >
                              Counter
                            </button>
                          </>
                        )}
                        <button
                          className="btn btn-sm btn-ghost"
                          style={{ padding: "4px 10px", fontSize: 11.5 }}
                          onClick={() => {
                            setActiveTab("bids");
                          }}
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── TAB 2: AUTOMATED BIDDING HUB ── */}
      {activeTab === "bids" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Header Explanation */}
          <div
            className="glass-card"
            style={{
              padding: "16px 20px",
              background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(240,246,242,0.7) 100%)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}>
                <Gavel size={18} style={{ color: "var(--lite-green)" }} />
                Automated Bidding & Negotiation Engine
              </h3>
              <p style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                Incoming bids are evaluated in real-time by AI against your authorized reserve floor prices. Automated acceptance triggers safely without overselling.
              </p>
            </div>
            <div className="live-badge" style={{ background: "var(--lite-green-dim)", color: "var(--lite-green)" }}>
              <span className="live-badge-dot" style={{ background: "var(--lite-green)" }} />
              REAL-TIME BID ENGINE ACTIVE
            </div>
          </div>

          {/* Bids List */}
          {incomingBids.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Gavel size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No bids received yet</p>
              <p style={{ fontSize: 13 }}>Buyers will place bids from the marketplace. Incoming offers will appear here automatically.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {incomingBids.map((b) => {
                const batch = batches.find((x) => x.id === b.listing_id);
                const buyer = buyersMap[b.buyer_id];
                const isActionable = b.status === "pending" || b.status === "under_review";
                const isBelowFloor = batch && b.offered_price_per_kg < batch.min_acceptable_price;

                return (
                  <div
                    key={b.id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      border: b.status === "pending" ? "1.5px solid var(--lite-green-border)" : "1px solid var(--border-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    {/* Top Row: Bidder & Badges */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 16, fontWeight: 700, color: "var(--cream)" }}>
                            {buyer?.name || `Buyer #${b.buyer_id}`}
                          </span>
                          <span className={`badge ${b.status === "accepted" ? "badge-lite-green" : b.status === "countered" ? "badge-orange" : b.status === "rejected" ? "badge-red" : "badge-dusty-pink"}`}>
                            {b.status.toUpperCase()}
                          </span>
                          {batch && (
                            <span className="badge badge-subtle" style={{ fontSize: 11 }}>
                              Listing #{batch.id}: {batch.produce_type} (Grade {batch.quality_grade})
                            </span>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 16, fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>
                          <span>Preference: {b.delivery_preference.toUpperCase()}</span>
                          {b.delivery_location && <span>Delivery: {b.delivery_location}</span>}
                          <span>Bid placed: {new Date(b.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                      </div>

                      {/* Financial Highlight */}
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--cream)" }}>
                          ₹{b.offered_price_per_kg}/kg
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                          Total: <strong>₹{fmt(b.total_offer_value)}</strong> for <strong>{b.requested_quantity}kg</strong>
                        </div>
                      </div>
                    </div>

                    {/* AI Evaluation Recommendation Banner */}
                    <div
                      style={{
                        padding: "10px 14px",
                        borderRadius: "var(--r-sm)",
                        background:
                          b.ai_recommendation === "accept"
                            ? "var(--lite-green-dim)"
                            : b.ai_recommendation === "counter"
                            ? "rgba(234, 88, 12, 0.1)"
                            : "rgba(220, 38, 38, 0.08)",
                        border:
                          b.ai_recommendation === "accept"
                            ? "1px solid var(--lite-green-border)"
                            : b.ai_recommendation === "counter"
                            ? "1px solid rgba(234, 88, 12, 0.25)"
                            : "1px solid rgba(220, 38, 38, 0.2)",
                        fontSize: 12.5,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                      }}
                    >
                      <Sparkles
                        size={16}
                        style={{
                          marginTop: 2,
                          color: b.ai_recommendation === "accept" ? "var(--lite-green)" : "#ea580c",
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, color: "var(--cream)", marginBottom: 2 }}>
                          AI Recommendation: {b.ai_recommendation?.toUpperCase()}
                          {b.ai_confidence && ` (${Math.round(b.ai_confidence * 100)}% confidence)`}
                        </div>
                        <div style={{ color: "var(--text-secondary)", lineHeight: 1.4 }}>
                          {b.ai_reasoning || "Evaluation based on price floor, shelf life, and buyer demand."}
                        </div>
                      </div>
                    </div>

                    {/* Counteroffer details if countered */}
                    {b.status === "countered" && (
                      <div
                        style={{
                          padding: "8px 12px",
                          borderRadius: "var(--r-sm)",
                          background: "rgba(240, 234, 224, 0.5)",
                          fontSize: 12.5,
                          border: "1px dashed var(--border)",
                        }}
                      >
                        <strong>Counteroffer Sent:</strong> ₹{b.counter_price_per_kg}/kg for {b.counter_quantity}kg.
                        {b.counter_notes && <span style={{ marginLeft: 6, color: "var(--text-subtle)" }}>Note: {b.counter_notes}</span>}
                      </div>
                    )}

                    {/* Rejection reason if rejected */}
                    {b.status === "rejected" && b.rejection_reason && (
                      <div style={{ fontSize: 12, color: "#dc2626" }}>
                        <strong>Rejection Reason:</strong> {b.rejection_reason}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-subtle)", paddingTop: 10 }}>
                      <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                        {batch && (
                          <span>
                            Seller Floor: <strong>₹{batch.min_acceptable_price}/kg</strong> | Asking: <strong>₹{batch.asking_price}/kg</strong>
                            {isBelowFloor && (
                              <span style={{ color: "#dc2626", fontWeight: 600, marginLeft: 8 }}>
                                ⚠️ Below authorized minimum price!
                              </span>
                            )}
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: 8 }}>
                        {isActionable && (
                          <>
                            <button
                              className="btn btn-sm btn-primary"
                              style={{
                                background: "var(--lite-green)",
                                borderColor: "var(--lite-green-border)",
                                padding: "6px 14px",
                              }}
                              onClick={() => handleAcceptBid(b.id)}
                              disabled={actionLoading === "accept-" + b.id || (isBelowFloor && b.status !== "countered")}
                              title={isBelowFloor ? "Cannot accept bid below seller authorized floor price" : "Accept bid and create order"}
                            >
                              <Check size={14} />
                              <span>{actionLoading === "accept-" + b.id ? "Reserving..." : "Accept Bid"}</span>
                            </button>

                            <button
                              className="btn btn-sm btn-ghost"
                              style={{ padding: "6px 14px" }}
                              onClick={() => handleOpenCounterModal(b)}
                              disabled={actionLoading === "counter-" + b.id}
                            >
                              <Edit3 size={13} />
                              <span>Counteroffer</span>
                            </button>

                            <button
                              className="btn btn-sm btn-ghost"
                              style={{ color: "#dc2626", padding: "6px 12px" }}
                              onClick={() => {
                                setRejectModalBid(b);
                                setRejectReason("Offer does not meet current farm floor pricing requirements.");
                              }}
                            >
                              <Ban size={13} />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        <button
                          className="btn btn-sm btn-ghost"
                          style={{ padding: "6px 10px", fontSize: 11 }}
                          onClick={() => {
                            if (batch) setBiddingHistoryBatch(batch);
                          }}
                        >
                          <History size={13} />
                          <span>Audit Trail</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: MY PRODUCE LISTINGS ── */}
      {activeTab === "inventory" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>Active Produce Listings ({batches.length})</h3>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                Manage asking prices, minimum price floors, and automated acceptance rules.
              </p>
            </div>
            <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
              <Plus size={15} />
              <span>Add New Produce Lot</span>
            </button>
          </div>

          {batches.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Boxes size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No produce listed yet</p>
              <button className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={() => setShowAddModal(true)}>
                List Your First Lot
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
              {batches.map((batch) => {
                const hours = hoursLeft(batch.usable_until);
                const badge = freshnessBadge(hours);
                const lotBids = incomingBids.filter((b) => b.listing_id === batch.id);
                const highestBid = lotBids.reduce((max, b) => Math.max(max, b.offered_price_per_kg), 0);

                return (
                  <div
                    key={batch.id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 12,
                      opacity: batch.status === "paused" || batch.status === "closed" ? 0.75 : 1,
                    }}
                  >
                    <div>
                      {/* Top Row: Produce & Badges */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: 17, color: "var(--cream)" }}>
                            {batch.produce_type}
                          </h4>
                          <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                            Category: {batch.category || "Vegetables"} · Grade {batch.quality_grade}
                          </span>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                          <span className={`badge ${badge.cls}`}>{badge.label}</span>
                          <span className={`badge ${batch.status === "available" ? "badge-lite-green" : batch.status === "paused" ? "badge-orange" : "badge-subtle"}`}>
                            {batch.status.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* Quantity & Pricing Details */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: 8,
                          padding: "10px 12px",
                          borderRadius: "var(--r-sm)",
                          background: "rgba(240, 234, 224, 0.4)",
                          margin: "8px 0",
                        }}
                      >
                        <div>
                          <span style={{ fontSize: 11, color: "var(--text-subtle)", display: "block" }}>Available Stock</span>
                          <strong style={{ fontSize: 14 }}>{fmt(batch.quantity_available)} kg</strong>
                          {batch.quantity_reserved > 0 && (
                            <span style={{ fontSize: 10.5, color: "var(--text-subtle)", display: "block" }}>
                              ({fmt(batch.quantity_reserved)} kg reserved)
                            </span>
                          )}
                        </div>
                        <div>
                          <span style={{ fontSize: 11, color: "var(--text-subtle)", display: "block" }}>Asking Price</span>
                          <strong style={{ fontSize: 14 }}>₹{batch.asking_price}/kg</strong>
                          <span style={{ fontSize: 10.5, color: "var(--text-subtle)", display: "block" }}>
                            Floor: ₹{batch.min_acceptable_price}/kg
                          </span>
                        </div>
                      </div>

                      {/* Bidding Summary */}
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 8 }}>
                        <span>Bids received: <strong>{lotBids.length}</strong></span>
                        {highestBid > 0 && (
                          <span style={{ marginLeft: 10, color: "var(--lite-green)", fontWeight: 600 }}>
                            Highest bid: ₹{highestBid}/kg
                          </span>
                        )}
                      </div>

                      {/* Automated Negotiation Settings */}
                      <div style={{ fontSize: 11.5, color: "var(--text-subtle)", display: "flex", gap: 12 }}>
                        <span>Auto-accept: <strong>{batch.auto_accept_bids ? "Enabled ✓" : "Off"}</strong></span>
                        <span>Auto-counter: <strong>{batch.auto_counter_bids ? "Enabled ✓" : "Off"}</strong></span>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div style={{ display: "flex", gap: 6, borderTop: "1px solid var(--border-subtle)", paddingTop: 10, flexWrap: "wrap" }}>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ flex: 1, fontSize: 11.5 }}
                        onClick={() => setEditingBatch(batch)}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>

                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ flex: 1, fontSize: 11.5 }}
                        onClick={() => handleToggleListingStatus(batch.id, batch.status)}
                      >
                        {batch.status === "paused" ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                        <span>{batch.status === "paused" ? "Resume" : "Pause"}</span>
                      </button>

                      {batch.status !== "closed" && (
                        <button
                          className="btn btn-sm btn-ghost"
                          style={{ fontSize: 11.5 }}
                          onClick={() => handleCloseListing(batch.id)}
                          title="Close listing"
                        >
                          Close
                        </button>
                      )}

                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ fontSize: 11.5 }}
                        onClick={() => setBiddingHistoryBatch(batch)}
                        title="View bid history"
                      >
                        <History size={13} />
                      </button>

                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ color: "#dc2626", fontSize: 11.5 }}
                        onClick={() => handleDeleteListing(batch.id)}
                        title="Delete listing"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: ORDERS & DISPATCHES ── */}
      {activeTab === "orders" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>Confirmed Orders & Cold-Chain Dispatches ({orders.length})</h3>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                Track vehicle allocation, advance dispatch progress, and download official receipts.
              </p>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Truck size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No confirmed orders yet</p>
              <p style={{ fontSize: 13 }}>Orders appear here once you accept a buyer's bid or instant buy.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {orders.map((ord) => {
                const buyer = buyersMap[ord.buyer_id];
                const batch = batches.find((b) => b.id === ord.batch_id);

                return (
                  <div
                    key={ord.id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 16,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontWeight: 700, fontSize: 15, color: "var(--cream)" }}>
                          Order #ORD-{ord.id}
                        </span>
                        <span className={`badge ${ord.status === "delivered" ? "badge-lite-green" : ord.status === "cancelled" ? "badge-red" : "badge-orange"}`}>
                          {ord.status.toUpperCase().replace("_", " ")}
                        </span>
                        {ord.invoice_number && (
                          <span className="badge badge-subtle" style={{ fontSize: 11 }}>
                            {ord.invoice_number}
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
                        Buyer: <strong>{buyer?.name || `Buyer #${ord.buyer_id}`}</strong> · Lot: {ord.quantity} kg of {batch?.produce_type || "produce"} @ ₹{ord.agreed_price}/kg
                      </div>

                      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
                        <span>Vehicle #{ord.vehicle_id || "Express"} assigned</span>
                        {ord.estimated_arrival && (
                          <span>ETA: {new Date(ord.estimated_arrival).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        )}
                        <span>Gross: ₹{fmt(ord.gross_value)} · Net Proceeds: <strong style={{ color: "var(--lite-green)" }}>₹{fmt(ord.supplier_proceeds)}</strong></span>
                      </div>

                      {ord.feedback_rating && (
                        <div style={{ marginTop: 6, fontSize: 12, color: "var(--lite-green)", display: "flex", alignItems: "center", gap: 6 }}>
                          <span>Buyer Rating: {"★".repeat(ord.feedback_rating)}{"☆".repeat(5 - ord.feedback_rating)}</span>
                          {ord.feedback_comment && <span style={{ color: "var(--text-subtle)" }}>"{ord.feedback_comment}"</span>}
                        </div>
                      )}
                    </div>

                    {/* Status Advance Controls */}
                    <div style={{ display: "flex", gap: 8 }}>
                      {ord.status === "confirmed" && (
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                          onClick={() => handleAdvanceOrderStatus(ord.id, "pickup_scheduled")}
                        >
                          Schedule Pickup
                        </button>
                      )}
                      {ord.status === "pickup_scheduled" && (
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                          onClick={() => handleAdvanceOrderStatus(ord.id, "picked_up")}
                        >
                          Mark Picked Up
                        </button>
                      )}
                      {ord.status === "picked_up" && (
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                          onClick={() => handleAdvanceOrderStatus(ord.id, "in_transit")}
                        >
                          Mark In-Transit
                        </button>
                      )}
                      {ord.status === "in_transit" && (
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                          onClick={() => handleAdvanceOrderStatus(ord.id, "delivered")}
                        >
                          Confirm Delivery
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5: AI PRICING INSIGHTS ── */}
      {activeTab === "insights" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            className="glass-card"
            style={{
              padding: 20,
              background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(240,246,242,0.7) 100%)",
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles size={18} style={{ color: "var(--lite-green)" }} />
              Autonomous AI Pricing & Demand Recommendations
            </h3>
            <p style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
              The Surplus Monitoring Agent continuously cross-references shelf-life decay with real-time buyer demand ceilings to advise optimal discount thresholds.
            </p>
          </div>

          {/* Section A: Spoilage Risks & Dynamic Discount Suggestions */}
          <div>
            <h4 style={{ margin: "0 0 10px 0", fontSize: 15 }}>Urgent Freshness & Pricing Adjustments</h4>
            {aiInsights.spoilage_risks.length === 0 ? (
              <div className="glass-card" style={{ padding: 24, textAlign: "center", color: "var(--text-subtle)", fontSize: 13 }}>
                ✓ No inventory currently at critical spoilage risk. All lots have healthy shelf-life margins.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {aiInsights.spoilage_risks.map((risk) => (
                  <div
                    key={risk.batch_id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      border: "1.5px solid rgba(220, 38, 38, 0.3)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 14,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <strong style={{ fontSize: 15, color: "var(--cream)" }}>
                          {risk.produce_type} ({risk.quantity_kg} kg)
                        </strong>
                        <span className="badge badge-red">{risk.hours_left}h shelf life left</span>
                      </div>
                      <p style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "var(--text-secondary)", maxWidth: 600 }}>
                        {risk.reason}
                      </p>
                      <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--text-subtle)", marginTop: 6 }}>
                        <span>Current Asking: <strong>₹{risk.current_price}/kg</strong></span>
                        <span>Authorized Floor: <strong>₹{risk.floor_price}/kg</strong></span>
                        <span style={{ color: "var(--lite-green)" }}>
                          AI Target: <strong>₹{risk.recommended_price}/kg</strong> ({risk.recommended_discount_pct}% discount)
                        </span>
                      </div>
                    </div>

                    <button
                      className="btn btn-sm btn-primary"
                      style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                      onClick={async () => {
                        try {
                          await api.updateInventory(risk.batch_id, { asking_price: risk.recommended_price });
                          toast(`Updated ${risk.produce_type} price to ₹${risk.recommended_price}/kg!`, "success");
                          await loadData();
                        } catch (e) {
                          toast(e.message, "error");
                        }
                      }}
                    >
                      Apply Recommended Price
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section B: Prospective High-Fit Buyers */}
          <div>
            <h4 style={{ margin: "16px 0 10px 0", fontSize: 15 }}>Prospective Commercial Buyer Matches</h4>
            {aiInsights.buyer_matches.length === 0 ? (
              <div className="glass-card" style={{ padding: 24, textAlign: "center", color: "var(--text-subtle)", fontSize: 13 }}>
                No active buyer demands currently matching this surplus inventory.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {aiInsights.buyer_matches.map((bm, idx) => (
                  <div
                    key={idx}
                    className="glass-card"
                    style={{
                      padding: "14px 18px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{bm.buyer_name}</span>
                        <span className="badge badge-subtle">{bm.buyer_type.toUpperCase()}</span>
                      </div>
                      <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {bm.fit_reason}
                      </p>
                    </div>
                    <span className="badge badge-lite-green" style={{ fontSize: 11 }}>
                      High Match Feasibility
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL 1: ADD SURPLUS PRODUCE ── */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 580, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Store size={20} style={{ color: "var(--lite-green)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>List Fresh Surplus Produce</h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setShowAddModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateSurplus} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Produce Name *</label>
                  <input
                    type="text"
                    required
                    className="input"
                    placeholder="e.g. Tomatoes"
                    value={form.produce_type}
                    onChange={(e) => setForm((p) => ({ ...p, produce_type: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Category</label>
                  <select
                    className="select"
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  >
                    <option value="Vegetables">Vegetables</option>
                    <option value="Fruits">Fruits</option>
                    <option value="Grains">Grains</option>
                    <option value="Herbs">Herbs</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Quantity (kg) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={form.quantity_available}
                    onChange={(e) => setForm((p) => ({ ...p, quantity_available: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Asking Price (₹/kg) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={form.asking_price}
                    onChange={(e) => setForm((p) => ({ ...p, asking_price: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label" title="Hard floor price: system will never sell below this">
                    Min Floor (₹/kg) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={form.min_acceptable_price}
                    onChange={(e) => setForm((p) => ({ ...p, min_acceptable_price: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Quality Grade</label>
                  <select
                    className="select"
                    value={form.quality_grade}
                    onChange={(e) => setForm((p) => ({ ...p, quality_grade: e.target.value }))}
                  >
                    <option value="A">Grade A (Premium / Firm)</option>
                    <option value="B">Grade B (Standard / Fresh)</option>
                    <option value="C">Grade C (Processing / Sauce)</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Freshness Deadline (Hours)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={form.shelf_life_hours}
                    onChange={(e) => setForm((p) => ({ ...p, shelf_life_hours: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Min Sale Qty (kg)</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    value={form.min_sale_quantity}
                    onChange={(e) => setForm((p) => ({ ...p, min_sale_quantity: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Pickup Location</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Nashik APMC Yard Gate 4"
                  value={form.pickup_location}
                  onChange={(e) => setForm((p) => ({ ...p, pickup_location: e.target.value }))}
                />
              </div>

              <div>
                <label className="form-label">Lot Description / Notes</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Morning harvest, high sugar content, safe crate packing"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                />
              </div>

              {/* Automated Bidding Rules Configuration */}
              <div
                style={{
                  padding: "12px 16px",
                  borderRadius: "var(--r-sm)",
                  background: "rgba(240, 234, 224, 0.4)",
                  border: "1px dashed var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <strong style={{ fontSize: 12.5, color: "var(--cream)" }}>
                  Automated Bidding Engine Rules:
                </strong>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={form.auto_accept_bids}
                    onChange={(e) => setForm((p) => ({ ...p, auto_accept_bids: e.target.checked }))}
                  />
                  <span>Automatically accept incoming bids &ge; minimum floor price (₹{form.min_acceptable_price}/kg)</span>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={form.auto_counter_bids}
                    onChange={(e) => setForm((p) => ({ ...p, auto_counter_bids: e.target.checked }))}
                  />
                  <span>Automatically counter offers below floor with optimal compromise price</span>
                </label>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create-listing"}
                  className="btn btn-primary"
                  style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                >
                  {actionLoading === "create-listing" ? "Publishing Lot..." : "Publish Surplus Lot"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: EDIT LISTING ── */}
      {editingBatch && (
        <div className="modal-backdrop" onClick={() => setEditingBatch(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 540, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Edit Listing #{editingBatch.id}: {editingBatch.produce_type}</h3>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setEditingBatch(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUpdateListing} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Available Qty (kg)</label>
                  <input
                    type="number"
                    className="input"
                    value={editingBatch.quantity_available}
                    onChange={(e) => setEditingBatch((p) => ({ ...p, quantity_available: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Asking Price (₹/kg)</label>
                  <input
                    type="number"
                    className="input"
                    value={editingBatch.asking_price}
                    onChange={(e) => setEditingBatch((p) => ({ ...p, asking_price: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Minimum Floor Price (₹/kg)</label>
                  <input
                    type="number"
                    className="input"
                    value={editingBatch.min_acceptable_price}
                    onChange={(e) => setEditingBatch((p) => ({ ...p, min_acceptable_price: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Pickup Location</label>
                  <input
                    type="text"
                    className="input"
                    value={editingBatch.pickup_location || ""}
                    onChange={(e) => setEditingBatch((p) => ({ ...p, pickup_location: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setEditingBatch(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "update-" + editingBatch.id}
                  className="btn btn-primary"
                  style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: COUNTEROFFER MODAL ── */}
      {counterModalBid && (
        <div className="modal-backdrop" onClick={() => setCounterModalBid(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 480, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Edit3 size={18} style={{ color: "#ea580c" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>Issue Seller Counteroffer</h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setCounterModalBid(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSendCounter} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ padding: "10px 14px", borderRadius: "var(--r-sm)", background: "rgba(240, 234, 224, 0.4)", fontSize: 12.5 }}>
                Buyer original offer: <strong>₹{counterModalBid.offered_price_per_kg}/kg</strong> for <strong>{counterModalBid.requested_quantity}kg</strong>.
              </div>

              <div>
                <label className="form-label">Your Counter Price (₹/kg) *</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  className="input"
                  value={counterPrice}
                  onChange={(e) => setCounterPrice(e.target.value)}
                />
              </div>

              <div>
                <label className="form-label">Notes for Buyer</label>
                <textarea
                  className="input"
                  rows={3}
                  value={counterNotes}
                  onChange={(e) => setCounterNotes(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setCounterModalBid(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "counter-" + counterModalBid.id}
                  className="btn btn-primary"
                  style={{ background: "#ea580c", borderColor: "#ea580c" }}
                >
                  {actionLoading === "counter-" + counterModalBid.id ? "Sending..." : "Submit Counteroffer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: REJECT BID MODAL ── */}
      {rejectModalBid && (
        <div className="modal-backdrop" onClick={() => setRejectModalBid(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 440, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h3 style={{ margin: 0, fontSize: 17, color: "#dc2626" }}>Reject Buyer Bid</h3>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setRejectModalBid(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleRejectBid} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                Reject bid of ₹{rejectModalBid.offered_price_per_kg}/kg for {rejectModalBid.requested_quantity}kg?
              </p>
              <div>
                <label className="form-label">Rejection Reason</label>
                <input
                  type="text"
                  className="input"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setRejectModalBid(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "reject-" + rejectModalBid.id}
                  className="btn btn-primary"
                  style={{ background: "#dc2626", borderColor: "#dc2626" }}
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 5: LISTING BIDDING HISTORY ── */}
      {biddingHistoryBatch && (
        <div className="modal-backdrop" onClick={() => setBiddingHistoryBatch(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 640, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <History size={18} style={{ color: "var(--lite-green)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  Bidding History: {biddingHistoryBatch.produce_type} (Listing #{biddingHistoryBatch.id})
                </h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setBiddingHistoryBatch(null)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 24, maxHeight: "65vh", overflowY: "auto" }}>
              {incomingBids.filter((b) => b.listing_id === biddingHistoryBatch.id).length === 0 ? (
                <div style={{ textAlign: "center", padding: 24, color: "var(--text-subtle)", fontSize: 13 }}>
                  No bids recorded for this listing yet.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {incomingBids
                    .filter((b) => b.listing_id === biddingHistoryBatch.id)
                    .map((b) => (
                      <div
                        key={b.id}
                        className="glass-card"
                        style={{ padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontWeight: 600 }}>{buyersMap[b.buyer_id]?.name || `Buyer #${b.buyer_id}`}</span>
                            <span className="badge badge-subtle">{b.status.toUpperCase()}</span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                            {new Date(b.created_at).toLocaleString()} · Qty: {b.requested_quantity}kg
                          </div>
                          {b.ai_reasoning && (
                            <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 4 }}>
                              AI: {b.ai_reasoning}
                            </div>
                          )}
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <strong style={{ fontSize: 15 }}>₹{b.offered_price_per_kg}/kg</strong>
                          <div style={{ fontSize: 11, color: "var(--text-subtle)" }}>Total: ₹{fmt(b.total_offer_value)}</div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
