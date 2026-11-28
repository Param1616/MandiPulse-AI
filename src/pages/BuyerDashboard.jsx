import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { parseApiDate } from "../utils/date";
import {
  ShoppingBag,
  Plus,
  Boxes,
  Truck,
  Sparkles,
  MapPin,
  Phone,
  RefreshCw,
  X,
  Check,
  Ban,
  Zap,
  Search,
  DollarSign,
  Gavel,
  FileText,
  Star,
  Download,
  Building,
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

export default function BuyerDashboard({ onNavigate }) {
  const { buyerUser, openLogin, user } = useAuth();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("marketplace"); // "marketplace" | "bids" | "orders" | "demands" | "assistant"
  const [demands, setDemands] = useState([]);
  const [myBids, setMyBids] = useState([]);
  const [orders, setOrders] = useState([]);
  const [suppliersMap, setSuppliersMap] = useState({});
  const [availableSurplus, setAvailableSurplus] = useState([]);
  const [, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  // Marketplace Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedGrade, setSelectedGrade] = useState("ALL");
  const [maxPriceFilter, setMaxPriceFilter] = useState("");
  const [freshnessFilter, setFreshnessFilter] = useState("ALL"); // "ALL" | "URGENT" | "FRESH"
  const [sortBy, setSortBy] = useState("relevance"); // "relevance" | "price_asc" | "price_desc" | "urgency"

  // Modals state
  const [bidModalLot, setBidModalLot] = useState(null);
  const [bidForm, setBidForm] = useState({
    requested_quantity: "",
    offered_price_per_kg: "",
    delivery_preference: "delivery",
    desired_delivery_date: "",
    delivery_location: "",
    max_budget: "",
  });

  const [instantBuyLot, setInstantBuyLot] = useState(null);
  const [instantBuyQty, setInstantBuyQty] = useState("");

  const [showDemandModal, setShowDemandModal] = useState(false);
  const [demandForm, setDemandForm] = useState({
    produce_type: "Tomatoes",
    quantity_required: "150",
    maximum_price: "20",
    quality_requirement: "A,B",
    delivery_hours: "24",
    delivery_location: "",
  });

  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const [feedbackModalOrder, setFeedbackModalOrder] = useState(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState("");

  const prevSurplusCountRef = useRef(null);

  const loadData = useCallback(async (isSilent = false) => {
    if (!buyerUser) return;
    try {
      const buyerId = buyerUser.buyer_id || buyerUser.id;
      const [allDemands, myBidsData, allOrders, allSuppliers, allSurplus] = await Promise.all([
        api.demands(),
        api.buyerMyBids(buyerId),
        api.orders(),
        api.suppliers(),
        api.inventory(),
      ]);

      const sMap = {};
      allSuppliers.forEach((s) => {
        sMap[s.id] = s;
      });
      setSuppliersMap(sMap);

      const myDemandsList = allDemands.filter((d) => d.buyer_id === buyerId);
      const myOrdersList = allOrders.filter((o) => o.buyer_id === buyerId);
      const openLots = allSurplus.filter((s) => s.status === "available" && s.quantity_available > 0);

      // Alert buyer if a new surplus lot was posted in real time
      if (prevSurplusCountRef.current !== null && openLots.length > prevSurplusCountRef.current) {
        const newest = openLots[openLots.length - 1];
        toast(`🟢 REAL-TIME ALERT: Farmer listed ${newest.quantity_available} kg fresh ${newest.produce_type} @ ₹${newest.asking_price}/kg!`, "success");
      }
      prevSurplusCountRef.current = openLots.length;

      setDemands(myDemandsList);
      setMyBids(myBidsData);
      setOrders(myOrdersList);
      setAvailableSurplus(openLots);

      if (!bidForm.delivery_location && buyerUser.location) {
        setBidForm((prev) => ({ ...prev, delivery_location: buyerUser.location }));
      }
      if (!demandForm.delivery_location && buyerUser.location) {
        setDemandForm((prev) => ({ ...prev, delivery_location: buyerUser.location }));
      }
    } catch (err) {
      if (!isSilent) toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [buyerUser, toast, bidForm.delivery_location, demandForm.delivery_location]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      loadData(true);
    }, 3500);
    return () => clearInterval(interval);
  }, [loadData]);

  // Open Bid Modal for a Lot
  const handleOpenBidModal = (lot) => {
    setBidModalLot(lot);
    setBidForm({
      requested_quantity: lot.min_sale_quantity?.toString() || "50",
      offered_price_per_kg: (lot.asking_price * 0.95).toFixed(1),
      delivery_preference: "delivery",
      desired_delivery_date: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16),
      delivery_location: buyerUser?.location || "Mumbai Central Hub",
      max_budget: (lot.quantity_available * lot.asking_price).toString(),
    });
  };

  // Submit Bid
  const handleSubmitBid = async (e) => {
    e.preventDefault();
    if (!buyerUser || !bidModalLot) return;
    const qty = Number(bidForm.requested_quantity);
    const price = Number(bidForm.offered_price_per_kg);

    if (!qty || qty <= 0) {
      toast("Please enter a valid requested quantity", "error");
      return;
    }
    if (!price || price <= 0) {
      toast("Please enter a valid offered price", "error");
      return;
    }
    if (qty > bidModalLot.quantity_available) {
      toast(`Requested quantity cannot exceed available stock (${bidModalLot.quantity_available}kg)`, "error");
      return;
    }

    setActionLoading("submit-bid");
    try {
      const res = await api.createBid({
        listing_id: bidModalLot.id,
        buyer_id: buyerUser.buyer_id || buyerUser.id,
        requested_quantity: qty,
        offered_price_per_kg: price,
        delivery_preference: bidForm.delivery_preference,
        desired_delivery_date: bidForm.desired_delivery_date ? new Date(bidForm.desired_delivery_date).toISOString() : undefined,
        delivery_location: bidForm.delivery_location || buyerUser.location,
        max_budget: bidForm.max_budget ? Number(bidForm.max_budget) : undefined,
      });

      if (res.status === "accepted") {
        toast(`⚡ INSTANT ACCEPTANCE! Seller auto-rules accepted your bid! Order created.`, "success");
      } else if (res.status === "countered") {
        toast(`⚠️ Seller auto-countered at ₹${res.counter_price_per_kg}/kg! Check My Bids to accept.`, "info");
      } else {
        toast(`✅ Bid submitted: ${qty}kg @ ₹${price}/kg! Seller & AI Bidding Mesh notified.`, "success");
      }

      setBidModalLot(null);
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to place bid", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Instant Buy execution
  const handleExecuteInstantBuy = async (e) => {
    e.preventDefault();
    if (!buyerUser || !instantBuyLot) return;
    const qty = Number(instantBuyQty);
    if (!qty || qty <= 0) {
      toast("Please enter a valid purchase quantity", "error");
      return;
    }
    setActionLoading("instant-buy-" + instantBuyLot.id);
    try {
      const order = await api.instantBuy(instantBuyLot.id, {
        buyer_id: buyerUser.buyer_id || buyerUser.id,
        quantity: qty,
        delivery_location: buyerUser.location,
      });
      toast(`🎉 Purchased ${qty}kg of ${instantBuyLot.produce_type}! Order #ORD-${order.id} confirmed with cold-chain transit.`, "success");
      setInstantBuyLot(null);
      await loadData();
    } catch (err) {
      toast(err.message || "Instant purchase failed", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Buyer accepts seller counteroffer
  const handleAcceptCounteroffer = async (bidId) => {
    setActionLoading("accept-counter-" + bidId);
    try {
      const order = await api.acceptBid(bidId);
      toast(`🎉 Counteroffer accepted! Order #ORD-${order.id} created and dispatched.`, "success");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setActionLoading(null);
    }
  };

  // Buyer withdraws bid
  const handleWithdrawBid = async (bidId) => {
    if (!window.confirm("Withdraw this bid?")) return;
    try {
      await api.withdrawBid(bidId);
      toast(`Bid #${bidId} withdrawn`, "info");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  // Create Purchase Requirement (Demand)
  const handleCreateDemand = async (e) => {
    e.preventDefault();
    if (!buyerUser) return;
    setActionLoading("create-demand");
    try {
      const hours = Number(demandForm.delivery_hours) || 24;
      const deadline = new Date(Date.now() + hours * 3600 * 1000).toISOString();

      await api.createDemand({
        buyer_id: buyerUser.buyer_id || buyerUser.id,
        produce_type: demandForm.produce_type,
        quantity_required: Number(demandForm.quantity_required),
        maximum_price: Number(demandForm.maximum_price),
        quality_requirement: demandForm.quality_requirement,
        delivery_deadline: deadline,
        delivery_location: demandForm.delivery_location || buyerUser.location,
      });

      toast(`Demand posted for ${demandForm.quantity_required}kg ${demandForm.produce_type}! Matching engine initiated.`, "success");
      setShowDemandModal(false);
      await loadData();
    } catch (err) {
      toast(err.message || "Failed to post demand", "error");
    } finally {
      setActionLoading(null);
    }
  };

  // View Invoice
  const handleViewInvoice = async (orderId) => {
    try {
      const inv = await api.getOrderInvoice(orderId);
      setInvoiceData(inv);
      setInvoiceModalOrder(orderId);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  // Submit Feedback
  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackModalOrder) return;
    try {
      await api.submitFeedback(feedbackModalOrder, {
        rating: Number(feedbackRating),
        comment: feedbackComment,
      });
      toast("Thank you! Quality feedback recorded.", "success");
      setFeedbackModalOrder(null);
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  // Filter & Sort Available Surplus for Marketplace
  const filteredSurplus = availableSurplus.filter((item) => {
    // Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchName = item.produce_type.toLowerCase().includes(term);
      const supplier = suppliersMap[item.supplier_id];
      const matchSup = supplier && supplier.name.toLowerCase().includes(term);
      const matchLoc = (item.pickup_location || "").toLowerCase().includes(term);
      if (!matchName && !matchSup && !matchLoc) return false;
    }
    // Category
    if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
      return false;
    }
    // Grade
    if (selectedGrade !== "ALL" && item.quality_grade !== selectedGrade) {
      return false;
    }
    // Max Price
    if (maxPriceFilter && item.asking_price > Number(maxPriceFilter)) {
      return false;
    }
    // Freshness
    const hours = hoursLeft(item.usable_until);
    if (freshnessFilter === "URGENT" && hours > 24) return false;
    if (freshnessFilter === "FRESH" && hours <= 24) return false;

    return true;
  });

  // Sort
  filteredSurplus.sort((a, b) => {
    if (sortBy === "price_asc") return a.asking_price - b.asking_price;
    if (sortBy === "price_desc") return b.asking_price - a.asking_price;
    if (sortBy === "urgency") return hoursLeft(a.usable_until) - hoursLeft(b.usable_until);
    return b.id - a.id; // relevance / newest
  });

  // Metrics
  const totalExpenditure = orders.reduce((acc, o) => acc + (o.gross_value || 0) + (o.transport_cost || 0), 0);
  const totalKgPurchased = orders.reduce((acc, o) => acc + (o.quantity || 0), 0);
  const activeOrders = orders.filter((o) => ["confirmed", "pickup_scheduled", "picked_up", "in_transit"].includes(o.status));
  const pendingBuyerBids = myBids.filter((b) => ["pending", "under_review", "countered"].includes(b.status));
  const acceptedBuyerBids = myBids.filter((b) => b.status === "accepted");

  // Reference savings calculation (assuming standard retail APMC market is ~25% higher)
  const estimatedSavings = Math.round(totalExpenditure * 0.22);

  if (!buyerUser) {
    return (
      <div className="glass-card" style={{ padding: 48, textAlign: "center", maxWidth: 540, margin: "40px auto" }}>
        <ShoppingBag size={48} style={{ color: "var(--burgundy)", margin: "0 auto 16px auto" }} />
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: 24, marginBottom: 8, color: "var(--cream)" }}>
          Commercial Buyer Portal
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 24 }}>
          {user && user.role === "seller" ? (
            <>
              You are currently signed in as <strong>{user.name}</strong> (Farmer/Seller). To browse produce, submit bids, and track orders as a buyer, please switch to a buyer account or navigate back to the Farmer Portal.
            </>
          ) : (
            <>
              Please sign in or register your wholesale buyer/kitchen account to browse the farm surplus marketplace, submit bids, and track cold-chain deliveries.
            </>
          )}
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn btn-primary" style={{ background: "var(--burgundy)" }} onClick={() => openLogin("login", "buyer")}>
            {user && user.role === "seller" ? "Switch to Buyer Account" : "Sign In as Buyer"}
          </button>
          <button className="btn btn-ghost" onClick={() => openLogin("signup", "buyer")}>
            Register Commercial Kitchen
          </button>
          {user && user.role === "seller" && onNavigate && (
            <button
              className="btn btn-ghost"
              style={{ border: "1px solid var(--lite-green-border)", color: "var(--lite-green)" }}
              onClick={() => onNavigate("seller")}
            >
              Go to Farmer Portal
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="buyer-dashboard-page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* ── Buyer Identity Banner ── */}
      <div
        className="glass-card"
        style={{
          padding: "20px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          border: "1px solid rgba(139, 38, 53, 0.25)",
          background: "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(250,242,244,0.85) 100%)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: "var(--r-md)",
              background: "var(--burgundy-dim)",
              color: "var(--burgundy)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ShoppingBag size={26} />
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontFamily: "var(--font-display)", color: "var(--cream)" }}>
                {buyerUser.name}
              </h2>
              <span className="badge badge-dusty-pink" style={{ fontSize: 11 }}>
                {buyerUser.buyer_type?.toUpperCase() || "COMMERCIAL BUYER"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 14, fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <MapPin size={13} /> {buyerUser.location}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Phone size={13} /> {buyerUser.contact || "Active Contact"}
              </span>
              {user && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, color: "var(--burgundy)" }}>
                  <Building size={13} /> {user.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button
            className="btn btn-primary"
            style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
            onClick={() => setShowDemandModal(true)}
          >
            <Plus size={16} />
            <span>Post Buy Requirement</span>
          </button>
          <button className="btn btn-ghost" onClick={() => loadData()} title="Refresh live marketplace">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {/* ── KPI Metrics Grid ── */}
      <div className="metrics-grid">
        <div className="metric-card glass-card">
          <div className="metric-header">
            <span className="metric-label">Marketplace Surplus</span>
            <Boxes size={16} style={{ color: "var(--burgundy)" }} />
          </div>
          <div className="metric-val">{availableSurplus.length} lots</div>
          <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            {fmt(availableSurplus.reduce((a, b) => a + b.quantity_available, 0))} kg available now
          </div>
        </div>

        <div className="metric-card glass-card">
          <div className="metric-header">
            <span className="metric-label">My Active Bids</span>
            <Gavel size={16} style={{ color: "var(--dusty-pink)" }} />
          </div>
          <div className="metric-val">{pendingBuyerBids.length}</div>
          <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            {acceptedBuyerBids.length} bid(s) accepted by sellers
          </div>
        </div>

        <div className="metric-card glass-card">
          <div className="metric-header">
            <span className="metric-label">Orders in Transit</span>
            <Truck size={16} style={{ color: "var(--lite-green)" }} />
          </div>
          <div className="metric-val" style={{ color: activeOrders.length > 0 ? "var(--lite-green)" : undefined }}>
            {activeOrders.length}
          </div>
          <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            {orders.length} orders ({fmt(totalKgPurchased)} kg total purchased)
          </div>
        </div>

        <div className="metric-card glass-card">
          <div className="metric-header">
            <span className="metric-label">Est. Surplus Savings</span>
            <DollarSign size={16} style={{ color: "var(--lite-green)" }} />
          </div>
          <div className="metric-val" style={{ color: "var(--lite-green)" }}>
            {fmtInr(estimatedSavings)}
          </div>
          <div className="metric-footer" style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            Vs. traditional wholesale mandi rates
          </div>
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
          className={`btn btn-sm ${activeTab === "marketplace" ? "btn-primary" : "btn-ghost"}`}
          style={{
            borderRadius: 20,
            padding: "6px 18px",
            background: activeTab === "marketplace" ? "var(--burgundy)" : undefined,
          }}
          onClick={() => setActiveTab("marketplace")}
        >
          <Boxes size={14} />
          <span>Surplus Marketplace ({availableSurplus.length})</span>
        </button>

        <button
          className={`btn btn-sm ${activeTab === "bids" ? "btn-primary" : "btn-ghost"}`}
          style={{
            borderRadius: 20,
            padding: "6px 18px",
            background: activeTab === "bids" ? "var(--burgundy)" : undefined,
          }}
          onClick={() => setActiveTab("bids")}
        >
          <Gavel size={14} />
          <span>My Bids & Negotiations</span>
          {pendingBuyerBids.length > 0 && (
            <span className="badge badge-orange" style={{ fontSize: 10, padding: "1px 6px", marginLeft: 4 }}>
              {pendingBuyerBids.length}
            </span>
          )}
        </button>

        <button
          className={`btn btn-sm ${activeTab === "orders" ? "btn-primary" : "btn-ghost"}`}
          style={{
            borderRadius: 20,
            padding: "6px 18px",
            background: activeTab === "orders" ? "var(--burgundy)" : undefined,
          }}
          onClick={() => setActiveTab("orders")}
        >
          <Truck size={14} />
          <span>My Orders & Invoices ({orders.length})</span>
        </button>

        <button
          className={`btn btn-sm ${activeTab === "demands" ? "btn-primary" : "btn-ghost"}`}
          style={{
            borderRadius: 20,
            padding: "6px 18px",
            background: activeTab === "demands" ? "var(--burgundy)" : undefined,
          }}
          onClick={() => setActiveTab("demands")}
        >
          <FileText size={14} />
          <span>My Demands ({demands.length})</span>
        </button>

        <button
          className={`btn btn-sm ${activeTab === "assistant" ? "btn-primary" : "btn-ghost"}`}
          style={{
            borderRadius: 20,
            padding: "6px 18px",
            background: activeTab === "assistant" ? "var(--burgundy)" : undefined,
          }}
          onClick={() => setActiveTab("assistant")}
        >
          <Sparkles size={14} />
          <span>AI Buyer Assistant</span>
        </button>
      </div>

      {/* ── TAB 1: FULL SURPLUS MARKETPLACE ── */}
      {activeTab === "marketplace" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Search & Filter Toolbar */}
          <div
            className="glass-card"
            style={{
              padding: "16px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              {/* Search Bar */}
              <div style={{ position: "relative", flex: 2, minWidth: 220 }}>
                <Search
                  size={16}
                  style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-subtle)" }}
                />
                <input
                  type="text"
                  className="input"
                  style={{ paddingLeft: 36 }}
                  placeholder="Search produce name, farm, or mandi location..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              {/* Category Filter */}
              <div style={{ minWidth: 140 }}>
                <select
                  className="select"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  <option value="Vegetables">Vegetables</option>
                  <option value="Fruits">Fruits</option>
                  <option value="Grains">Grains</option>
                  <option value="Herbs">Herbs</option>
                </select>
              </div>

              {/* Quality Grade Filter */}
              <div style={{ minWidth: 130 }}>
                <select
                  className="select"
                  value={selectedGrade}
                  onChange={(e) => setSelectedGrade(e.target.value)}
                >
                  <option value="ALL">All Grades</option>
                  <option value="A">Grade A (Premium)</option>
                  <option value="B">Grade B (Standard)</option>
                  <option value="C">Grade C (Processing)</option>
                </select>
              </div>

              {/* Freshness Urgency Filter */}
              <div style={{ minWidth: 140 }}>
                <select
                  className="select"
                  value={freshnessFilter}
                  onChange={(e) => setFreshnessFilter(e.target.value)}
                >
                  <option value="ALL">All Freshness</option>
                  <option value="URGENT">Urgent (&lt;24h)</option>
                  <option value="FRESH">Fresh (&gt;24h)</option>
                </select>
              </div>

              {/* Max Price Filter */}
              <div style={{ minWidth: 120 }}>
                <input
                  type="number"
                  className="input"
                  placeholder="Max ₹/kg"
                  value={maxPriceFilter}
                  onChange={(e) => setMaxPriceFilter(e.target.value)}
                />
              </div>

              {/* Sort By */}
              <div style={{ minWidth: 160 }}>
                <select
                  className="select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="relevance">Sort: Newest</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="urgency">Urgency: Expiring Soon</option>
                </select>
              </div>
            </div>

            {/* Active Filters Pill Bar */}
            {(searchTerm || selectedCategory !== "ALL" || selectedGrade !== "ALL" || freshnessFilter !== "ALL") && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-subtle)" }}>
                <span>Showing {filteredSurplus.length} matching lot(s)</span>
                <button
                  className="btn btn-sm btn-ghost"
                  style={{ padding: "2px 8px", fontSize: 11 }}
                  onClick={() => {
                    setSearchTerm("");
                    setSelectedCategory("ALL");
                    setSelectedGrade("ALL");
                    setFreshnessFilter("ALL");
                  }}
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>

          {/* Produce Cards Grid */}
          {filteredSurplus.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Boxes size={40} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No surplus lots match your filter criteria.</p>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory("ALL");
                  setSelectedGrade("ALL");
                }}
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
              {filteredSurplus.map((lot) => {
                const supplier = suppliersMap[lot.supplier_id];
                const hours = hoursLeft(lot.usable_until);
                const badge = freshnessBadge(hours);

                return (
                  <div
                    key={lot.id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 14,
                      border: hours <= 24 ? "1.5px solid rgba(234, 88, 12, 0.4)" : "1px solid var(--border-subtle)",
                    }}
                  >
                    <div>
                      {/* Top Header: Produce & Badges */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: 18, color: "var(--cream)", fontWeight: 700 }}>
                            {lot.produce_type}
                          </h4>
                          <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                            Category: {lot.category || "Vegetables"} · Grade {lot.quality_grade}
                          </span>
                        </div>
                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      </div>

                      {/* Producer & Origin */}
                      <div style={{ fontSize: 12.5, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                        <Store size={13} style={{ color: "var(--lite-green)" }} />
                        <strong>{supplier?.name || `Producer #${lot.supplier_id}`}</strong>
                      </div>

                      {/* Location & Min Qty */}
                      <div style={{ fontSize: 12, color: "var(--text-subtle)", display: "flex", gap: 12, marginBottom: 10 }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <MapPin size={12} /> {lot.pickup_location || supplier?.location || "Mandi Yard"}
                        </span>
                        <span>Min: {lot.min_sale_quantity}kg</span>
                      </div>

                      {/* Quantity & Asking Price Highlight */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 14px",
                          borderRadius: "var(--r-sm)",
                          background: "rgba(240, 234, 224, 0.5)",
                          border: "1px dashed var(--border)",
                        }}
                      >
                        <div>
                          <span style={{ fontSize: 11, color: "var(--text-subtle)", display: "block" }}>Available Stock</span>
                          <strong style={{ fontSize: 16 }}>{fmt(lot.quantity_available)} kg</strong>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <span style={{ fontSize: 11, color: "var(--text-subtle)", display: "block" }}>Asking Rate</span>
                          <strong style={{ fontSize: 18, color: "var(--cream)" }}>₹{lot.asking_price}/kg</strong>
                        </div>
                      </div>

                      {lot.description && (
                        <p style={{ margin: "8px 0 0 0", fontSize: 12, color: "var(--text-subtle)", lineHeight: 1.35 }}>
                          "{lot.description}"
                        </p>
                      )}
                    </div>

                    {/* Dual Action: Place Custom Bid vs Instant Procure */}
                    <div style={{ display: "flex", gap: 8, borderTop: "1px solid var(--border-subtle)", paddingTop: 12 }}>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ flex: 1, padding: "8px 12px", fontSize: 12.5, border: "1px solid var(--border)" }}
                        onClick={() => handleOpenBidModal(lot)}
                      >
                        <Gavel size={14} />
                        <span>Place Bid</span>
                      </button>

                      <button
                        className="btn btn-sm btn-primary"
                        style={{
                          flex: 1.2,
                          padding: "8px 12px",
                          fontSize: 12.5,
                          background: "var(--burgundy)",
                          borderColor: "var(--burgundy)",
                        }}
                        onClick={() => {
                          setInstantBuyLot(lot);
                          setInstantBuyQty(lot.min_sale_quantity?.toString() || "50");
                        }}
                      >
                        <Zap size={14} />
                        <span>Instant Buy</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: MY BIDS & NEGOTIATIONS ── */}
      {activeTab === "bids" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            className="glass-card"
            style={{
              padding: "16px 20px",
              background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(250,242,244,0.7) 100%)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}>
                <Gavel size={18} style={{ color: "var(--burgundy)" }} />
                My Active Bids & Live Negotiations ({myBids.length})
              </h3>
              <p style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                Track responses from agricultural suppliers, review automated counteroffers, and confirm transactions.
              </p>
            </div>
          </div>

          {myBids.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Gavel size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>You haven't placed any bids yet</p>
              <button className="btn btn-sm btn-primary" style={{ background: "var(--burgundy)", marginTop: 8 }} onClick={() => setActiveTab("marketplace")}>
                Browse Marketplace to Bid
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {myBids.map((b) => {
                const isPending = b.status === "pending" || b.status === "under_review";
                const isCountered = b.status === "countered";

                return (
                  <div
                    key={b.id}
                    className="glass-card"
                    style={{
                      padding: 18,
                      border: isCountered ? "1.5px solid #ea580c" : b.status === "accepted" ? "1px solid var(--lite-green-border)" : "1px solid var(--border-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 16, fontWeight: 700, color: "var(--cream)" }}>
                            Bid #{b.id} (Listing #{b.listing_id})
                          </span>
                          <span className={`badge ${b.status === "accepted" ? "badge-lite-green" : b.status === "countered" ? "badge-orange" : b.status === "rejected" ? "badge-red" : "badge-dusty-pink"}`}>
                            {b.status.toUpperCase()}
                          </span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text-subtle)", marginTop: 4 }}>
                          Preference: {b.delivery_preference.toUpperCase()} · Destination: {b.delivery_location || "Buyer Hub"} · Submitted: {new Date(b.created_at).toLocaleString()}
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--cream)" }}>
                          ₹{b.offered_price_per_kg}/kg
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                          Total: <strong>₹{fmt(b.total_offer_value)}</strong> for <strong>{b.requested_quantity}kg</strong>
                        </div>
                      </div>
                    </div>

                    {/* Counteroffer Highlight if Seller Countered */}
                    {isCountered && (
                      <div
                        style={{
                          padding: "12px 16px",
                          borderRadius: "var(--r-sm)",
                          background: "rgba(234, 88, 12, 0.1)",
                          border: "1.5px solid rgba(234, 88, 12, 0.3)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 12,
                        }}
                      >
                        <div>
                          <strong style={{ color: "#c2410c", fontSize: 14 }}>
                            Seller Counteroffer: ₹{b.counter_price_per_kg}/kg for {b.counter_quantity}kg
                          </strong>
                          {b.counter_notes && (
                            <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                              Note from seller: "{b.counter_notes}"
                            </p>
                          )}
                        </div>
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "#ea580c", borderColor: "#ea580c" }}
                          onClick={() => handleAcceptCounteroffer(b.id)}
                          disabled={actionLoading === "accept-counter-" + b.id}
                        >
                          <Check size={14} />
                          <span>{actionLoading === "accept-counter-" + b.id ? "Confirming..." : "Accept Counteroffer"}</span>
                        </button>
                      </div>
                    )}

                    {/* AI Evaluation Reasoning */}
                    {b.ai_reasoning && (
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", display: "flex", alignItems: "flex-start", gap: 6 }}>
                        <Sparkles size={13} style={{ color: "var(--burgundy)", marginTop: 2, flexShrink: 0 }} />
                        <span>AI Bidding Analysis: {b.ai_reasoning}</span>
                      </div>
                    )}

                    {/* Footer Actions */}
                    {(isPending || isCountered) && (
                      <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--border-subtle)", paddingTop: 10 }}>
                        <button
                          className="btn btn-sm btn-ghost"
                          style={{ color: "#dc2626", fontSize: 12 }}
                          onClick={() => handleWithdrawBid(b.id)}
                        >
                          <Ban size={13} />
                          <span>Withdraw Bid</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: MY ORDERS & INVOICES ── */}
      {activeTab === "orders" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>My Procured Orders & Cold-Chain Transit ({orders.length})</h3>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                Track vehicle allocation, download official receipts, and rate produce quality after delivery.
              </p>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <Truck size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No orders recorded yet</p>
              <button className="btn btn-sm btn-primary" style={{ background: "var(--burgundy)", marginTop: 8 }} onClick={() => setActiveTab("marketplace")}>
                Procure Surplus from Marketplace
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {orders.map((ord) => {
                const supplier = suppliersMap[ord.supplier_id];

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
                        Supplier: <strong>{supplier?.name || `Supplier #${ord.supplier_id}`}</strong> · Quantity: {ord.quantity} kg @ ₹{ord.agreed_price}/kg
                      </div>

                      <div style={{ display: "flex", gap: 16, fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
                        <span>Total Paid: <strong>₹{fmt(ord.gross_value + ord.transport_cost)}</strong></span>
                        <span>Vehicle #{ord.vehicle_id || "Standard Express"} assigned</span>
                        {ord.estimated_arrival && (
                          <span>ETA: {new Date(ord.estimated_arrival).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        )}
                      </div>

                      {ord.feedback_rating && (
                        <div style={{ marginTop: 6, fontSize: 12, color: "var(--lite-green)", display: "flex", alignItems: "center", gap: 4 }}>
                          <span>Your Rating: {"★".repeat(ord.feedback_rating)}{"☆".repeat(5 - ord.feedback_rating)}</span>
                          {ord.feedback_comment && <span style={{ color: "var(--text-subtle)" }}>"{ord.feedback_comment}"</span>}
                        </div>
                      )}
                    </div>

                    {/* Actions: Invoice & Feedback */}
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ display: "flex", alignItems: "center", gap: 6 }}
                        onClick={() => handleViewInvoice(ord.id)}
                      >
                        <FileText size={14} />
                        <span>View Invoice</span>
                      </button>

                      {ord.status === "delivered" && !ord.feedback_rating && (
                        <button
                          className="btn btn-sm btn-primary"
                          style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                          onClick={() => {
                            setFeedbackModalOrder(ord.id);
                            setFeedbackRating(5);
                            setFeedbackComment("");
                          }}
                        >
                          <Star size={13} />
                          <span>Leave Review</span>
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

      {/* ── TAB 4: MY PURCHASE DEMANDS ── */}
      {activeTab === "demands" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 17 }}>My Open Purchase Demands ({demands.length})</h3>
              <p style={{ margin: "2px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
                The Matching Agent continuously pairs newly listed farm surplus lots to satisfy these quantities.
              </p>
            </div>
            <button className="btn btn-primary" style={{ background: "var(--burgundy)" }} onClick={() => setShowDemandModal(true)}>
              <Plus size={15} />
              <span>Post New Demand</span>
            </button>
          </div>

          {demands.length === 0 ? (
            <div className="glass-card" style={{ padding: 48, textAlign: "center", color: "var(--text-subtle)" }}>
              <FileText size={36} style={{ opacity: 0.4, margin: "0 auto 12px auto" }} />
              <p style={{ fontSize: 15, fontWeight: 500 }}>No purchase demands posted</p>
              <button className="btn btn-sm btn-primary" style={{ background: "var(--burgundy)", marginTop: 8 }} onClick={() => setShowDemandModal(true)}>
                Post Demand Now
              </button>
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
              {demands.map((d) => (
                <div key={d.id} className="glass-card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 17, color: "var(--cream)" }}>{d.produce_type}</h4>
                      <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                        Required: <strong>{d.quantity_required} kg</strong> · Max Price: <strong>₹{d.maximum_price}/kg</strong>
                      </span>
                    </div>
                    <span className={`badge ${d.status === "fulfilled" ? "badge-lite-green" : "badge-dusty-pink"}`}>
                      {d.status.toUpperCase()}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    Acceptable Quality: Grade {d.quality_requirement} · Deadline: {new Date(d.delivery_deadline).toLocaleString()}
                  </div>

                  <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      Fulfilled: {d.quantity_fulfilled || 0} / {d.quantity_required} kg
                    </span>
                    {d.status === "open" && (
                      <button
                        className="btn btn-sm btn-ghost"
                        style={{ color: "#dc2626", padding: "4px 8px", fontSize: 11.5 }}
                        onClick={async () => {
                          try {
                            await api.cancelDemand(d.id);
                            toast(`Demand #${d.id} cancelled`, "info");
                            await loadData();
                          } catch (e) {
                            toast(e.message, "error");
                          }
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5: AI BUYER ASSISTANT ── */}
      {activeTab === "assistant" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            className="glass-card"
            style={{
              padding: 20,
              background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(250,242,244,0.7) 100%)",
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}>
              <Sparkles size={18} style={{ color: "var(--burgundy)" }} />
              Autonomous AI Buyer Assistant
            </h3>
            <p style={{ margin: "4px 0 0 0", fontSize: 12.5, color: "var(--text-subtle)" }}>
              The matching agent compares your institutional needs against live farm surplus lots to recommend the best quality-price combinations.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {availableSurplus.slice(0, 4).map((lot) => {
              const supplier = suppliersMap[lot.supplier_id];
              const hours = hoursLeft(lot.usable_until);

              return (
                <div
                  key={lot.id}
                  className="glass-card"
                  style={{
                    padding: 18,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 14,
                  }}
                >
                  <div style={{ maxWidth: 640 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <strong style={{ fontSize: 16, color: "var(--cream)" }}>
                        {lot.produce_type} ({lot.quantity_available} kg @ ₹{lot.asking_price}/kg)
                      </strong>
                      <span className="badge badge-lite-green">Grade {lot.quality_grade}</span>
                      <span className="badge badge-subtle">{supplier?.name || "Local Producer"}</span>
                    </div>

                    <p style={{ margin: "6px 0 0 0", fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                      AI Match Fit: Available {hours > 24 ? "fresh" : "urgent surplus"} from {supplier?.location || "nearby mandi"}. 
                      Recommended bid price: ₹{(lot.asking_price * 0.94).toFixed(1)}/kg to maximize win probability and value recovery.
                    </p>
                  </div>

                  <button
                    className="btn btn-sm btn-primary"
                    style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
                    onClick={() => handleOpenBidModal(lot)}
                  >
                    <Gavel size={13} />
                    <span>Bid on this Lot</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MODAL 1: PLACE BID MODAL ── */}
      {bidModalLot && (
        <div className="modal-backdrop" onClick={() => setBidModalLot(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 520, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Gavel size={18} style={{ color: "var(--burgundy)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  Place Bid: {bidModalLot.produce_type} (Listing #{bidModalLot.id})
                </h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setBidModalLot(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitBid} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: "var(--r-sm)",
                  background: "rgba(240, 234, 224, 0.4)",
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 12.5,
                }}
              >
                <span>Stock Available: <strong>{bidModalLot.quantity_available} kg</strong></span>
                <span>Asking Rate: <strong>₹{bidModalLot.asking_price}/kg</strong></span>
                <span>Grade: <strong>{bidModalLot.quality_grade}</strong></span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Requested Qty (kg) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={bidModalLot.quantity_available}
                    className="input"
                    value={bidForm.requested_quantity}
                    onChange={(e) => setBidForm((p) => ({ ...p, requested_quantity: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Offered Price (₹/kg) *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    min="1"
                    className="input"
                    value={bidForm.offered_price_per_kg}
                    onChange={(e) => setBidForm((p) => ({ ...p, offered_price_per_kg: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: 12 }}>
                <div>
                  <label className="form-label">Fulfillment Preference</label>
                  <select
                    className="select"
                    value={bidForm.delivery_preference}
                    onChange={(e) => setBidForm((p) => ({ ...p, delivery_preference: e.target.value }))}
                  >
                    <option value="delivery">Delivery via MandiPulse Cold Chain</option>
                    <option value="pickup">Self Pickup from Farm/Mandi</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Desired Delivery Date & Time</label>
                  <input
                    type="datetime-local"
                    className="input"
                    value={bidForm.desired_delivery_date}
                    onChange={(e) => setBidForm((p) => ({ ...p, desired_delivery_date: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Delivery Destination</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Mumbai Kitchen Central Gate"
                  value={bidForm.delivery_location}
                  onChange={(e) => setBidForm((p) => ({ ...p, delivery_location: e.target.value }))}
                />
              </div>

              {/* Total Calculation Preview */}
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: "var(--r-sm)",
                  background: "var(--burgundy-dim)",
                  border: "1px solid rgba(139, 38, 53, 0.25)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: 13, color: "var(--cream)" }}>Total Bid Value:</span>
                <strong style={{ fontSize: 17, color: "var(--burgundy)" }}>
                  {fmtInr(Number(bidForm.requested_quantity || 0) * Number(bidForm.offered_price_per_kg || 0))}
                </strong>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setBidModalLot(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "submit-bid"}
                  className="btn btn-primary"
                  style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
                >
                  {actionLoading === "submit-bid" ? "Submitting Bid..." : "Submit Bid to Seller"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: INSTANT BUY MODAL ── */}
      {instantBuyLot && (
        <div className="modal-backdrop" onClick={() => setInstantBuyLot(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 460, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Zap size={18} style={{ color: "var(--burgundy)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>Instant Purchase: {instantBuyLot.produce_type}</h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setInstantBuyLot(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleExecuteInstantBuy} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Immediate procurement at seller's listed rate of <strong>₹{instantBuyLot.asking_price}/kg</strong>. Nearest available logistics vehicle will be automatically assigned.
              </div>

              <div>
                <label className="form-label">Purchase Quantity (kg) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  max={instantBuyLot.quantity_available}
                  className="input"
                  value={instantBuyQty}
                  onChange={(e) => setInstantBuyQty(e.target.value)}
                />
              </div>

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--r-sm)",
                  background: "rgba(240, 234, 224, 0.5)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Produce Value:</span>
                  <strong>₹{fmt(Number(instantBuyQty || 0) * instantBuyLot.asking_price)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-subtle)" }}>
                  <span>Cold-Chain Transit:</span>
                  <span>Calculated dynamically</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-subtle)" }}>
                  <span>Platform Fee (2%):</span>
                  <span>₹{fmt(Math.round(Number(instantBuyQty || 0) * instantBuyLot.asking_price * 0.02))}</span>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setInstantBuyLot(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "instant-buy-" + instantBuyLot.id}
                  className="btn btn-primary"
                  style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
                >
                  {actionLoading === "instant-buy-" + instantBuyLot.id ? "Confirming Order..." : "Confirm Instant Purchase"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: POST PURCHASE REQUIREMENT (DEMAND) ── */}
      {showDemandModal && (
        <div className="modal-backdrop" onClick={() => setShowDemandModal(false)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 520, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Plus size={18} style={{ color: "var(--burgundy)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>Post Buy Requirement</h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setShowDemandModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateDemand} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="form-label">Produce Name *</label>
                <input
                  type="text"
                  required
                  className="input"
                  placeholder="e.g. Tomatoes"
                  value={demandForm.produce_type}
                  onChange={(e) => setDemandForm((p) => ({ ...p, produce_type: e.target.value }))}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Quantity Required (kg) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={demandForm.quantity_required}
                    onChange={(e) => setDemandForm((p) => ({ ...p, quantity_required: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="form-label">Maximum Price (₹/kg) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={demandForm.maximum_price}
                    onChange={(e) => setDemandForm((p) => ({ ...p, maximum_price: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label className="form-label">Quality Requirement</label>
                  <select
                    className="select"
                    value={demandForm.quality_requirement}
                    onChange={(e) => setDemandForm((p) => ({ ...p, quality_requirement: e.target.value }))}
                  >
                    <option value="A,B">Grades A & B</option>
                    <option value="A">Grade A Only</option>
                    <option value="B">Grade B Only</option>
                    <option value="A,B,C">All Grades</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Delivery Deadline (Hours)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="input"
                    value={demandForm.delivery_hours}
                    onChange={(e) => setDemandForm((p) => ({ ...p, delivery_hours: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Delivery Location</label>
                <input
                  type="text"
                  className="input"
                  value={demandForm.delivery_location}
                  onChange={(e) => setDemandForm((p) => ({ ...p, delivery_location: e.target.value }))}
                />
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 6 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowDemandModal(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === "create-demand"}
                  className="btn btn-primary"
                  style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
                >
                  {actionLoading === "create-demand" ? "Posting Requirement..." : "Post Requirement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 4: INVOICE MODAL ── */}
      {invoiceModalOrder && invoiceData && (
        <div className="modal-backdrop" onClick={() => setInvoiceModalOrder(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 580, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <FileText size={18} style={{ color: "var(--burgundy)" }} />
                <h3 style={{ margin: 0, fontSize: 17 }}>Official Tax Invoice ({invoiceData.invoice_number})</h3>
              </div>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setInvoiceModalOrder(null)}>
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>MandiPulse AI Balancing Mesh</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>SDG 2 · Zero Hunger & Sustainable Logistics</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>Date: {invoiceData.date}</div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: "var(--lite-green)" }}>Status: PAID & SETTLED</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, fontSize: 12.5 }}>
                <div>
                  <strong style={{ display: "block", marginBottom: 2 }}>Supplier:</strong>
                  <div>{invoiceData.supplier.name}</div>
                  <div style={{ color: "var(--text-subtle)" }}>{invoiceData.supplier.location}</div>
                </div>
                <div>
                  <strong style={{ display: "block", marginBottom: 2 }}>Buyer:</strong>
                  <div>{invoiceData.buyer.name}</div>
                  <div style={{ color: "var(--text-subtle)" }}>{invoiceData.buyer.location}</div>
                </div>
              </div>

              {/* Line items table */}
              <div style={{ border: "1px solid var(--border)", borderRadius: "var(--r-sm)", overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                  <thead style={{ background: "rgba(240, 234, 224, 0.5)", textAlign: "left" }}>
                    <tr>
                      <th style={{ padding: "8px 12px" }}>Item</th>
                      <th style={{ padding: "8px 12px" }}>Quantity</th>
                      <th style={{ padding: "8px 12px" }}>Rate</th>
                      <th style={{ padding: "8px 12px", textAlign: "right" }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "8px 12px" }}>{invoiceData.produce.type} (Grade {invoiceData.produce.grade})</td>
                      <td style={{ padding: "8px 12px" }}>{invoiceData.produce.quantity_kg} kg</td>
                      <td style={{ padding: "8px 12px" }}>₹{invoiceData.produce.unit_price_inr}/kg</td>
                      <td style={{ padding: "8px 12px", textAlign: "right" }}>₹{fmt(invoiceData.produce.gross_amount)}</td>
                    </tr>
                    <tr style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "8px 12px" }}>Cold-Chain Logistics ({invoiceData.logistics.vehicle_type})</td>
                      <td style={{ padding: "8px 12px" }}>1 trip</td>
                      <td style={{ padding: "8px 12px" }}>Fixed</td>
                      <td style={{ padding: "8px 12px", textAlign: "right" }}>₹{fmt(invoiceData.logistics.transport_cost)}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: "8px 12px" }}>Platform Operations Fee (2%)</td>
                      <td style={{ padding: "8px 12px" }}>—</td>
                      <td style={{ padding: "8px 12px" }}>—</td>
                      <td style={{ padding: "8px 12px", textAlign: "right" }}>₹{fmt(invoiceData.platform_fee)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-subtle)", paddingTop: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>Total Paid:</span>
                <strong style={{ fontSize: 18, color: "var(--burgundy)" }}>
                  ₹{fmt(invoiceData.total_paid_by_buyer)}
                </strong>
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ background: "var(--burgundy)", borderColor: "var(--burgundy)" }}
                  onClick={() => window.print()}
                >
                  <Download size={14} />
                  <span>Print / Save Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 5: SUBMIT QUALITY FEEDBACK ── */}
      {feedbackModalOrder && (
        <div className="modal-backdrop" onClick={() => setFeedbackModalOrder(null)}>
          <div
            className="modal-box glass-card"
            style={{ maxWidth: 440, width: "95%", padding: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-subtle)" }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>Rate Produce Quality & Delivery</h3>
              <button className="btn-ghost" style={{ padding: 6 }} onClick={() => setFeedbackModalOrder(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitFeedback} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="form-label">Quality & Freshness Rating</label>
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        fontSize: 26,
                        color: s <= feedbackRating ? "#f59e0b" : "var(--border)",
                      }}
                      onClick={() => setFeedbackRating(s)}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="form-label">Comments / Delivery Notes</label>
                <textarea
                  className="input"
                  rows={3}
                  placeholder="e.g. Produce arrived crisp and within temperature specs."
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setFeedbackModalOrder(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ background: "var(--lite-green)", borderColor: "var(--lite-green-border)" }}
                >
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
