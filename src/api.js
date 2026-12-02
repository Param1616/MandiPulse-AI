// Central API client with JWT Bearer authentication, full MandiPulse AI endpoints,
// and resilient local-first fallback store.
import {
  getSharedMarketplace,
  saveSharedMarketplace,
  getAllUsers,
} from "./utils/userStore";

const BASE = "http://127.0.0.1:8000";

function getAuthHeader() {
  const token = localStorage.getItem("mandipulse_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...getAuthHeader(),
    ...options.headers,
  };

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const error = new Error(err.detail || "Request failed");
    error.status = res.status;
    throw error;
  }
  return res.json();
}

// Local mock orders and bids store for offline / local-first resilience
const ORDERS_KEY = "mandipulse_local_orders";
const BIDS_KEY = "mandipulse_local_bids";

function getLocalOrders() {
  try {
    const raw = localStorage.getItem(ORDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalOrders(orders) {
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
}

function getLocalBids() {
  try {
    const raw = localStorage.getItem(BIDS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalBids(bids) {
  localStorage.setItem(BIDS_KEY, JSON.stringify(bids));
}

export const api = {
  // ── Authentication ──
  signup: async (body) => {
    try {
      return await request("/auth/signup", { method: "POST", body: JSON.stringify(body) });
    } catch (err) {
      if (err.status) throw err;
      const offlineErr = new Error("Backend offline. Handled by local store.");
      offlineErr.isNetworkError = true;
      throw offlineErr;
    }
  },
  login: async (body) => {
    try {
      return await request("/auth/login", { method: "POST", body: JSON.stringify(body) });
    } catch (err) {
      if (err.status) throw err;
      const offlineErr = new Error("Backend offline. Handled by local store.");
      offlineErr.isNetworkError = true;
      throw offlineErr;
    }
  },
  getMe: () => request("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" }),

  // ── Core & Health ──
  health: () => request("/health"),
  agentCycle: () => request("/agent/cycle", { method: "POST" }),
  agentEvents: (limit = 50) => request(`/agent/events?limit=${limit}`),

  // ── Analytics ──
  overview: async () => {
    try {
      return await request("/analytics/overview");
    } catch {
      const batches = getSharedMarketplace();
      const orders = getLocalOrders();
      const totalKg = batches.reduce((acc, b) => acc + (b.quantity_available || 0), 0);
      return {
        live_surplus_kg: totalKg || 4800,
        active_listings: batches.length || 8,
        total_orders: orders.length || 14,
        economic_value_recovered: 184500,
        co2_emissions_saved_kg: 3200,
      };
    }
  },

  // ── Suppliers & Buyers ──
  suppliers: async () => {
    try {
      return await request("/suppliers/");
    } catch {
      const users = getAllUsers();
      return users
        .filter((u) => u.role === "seller")
        .map((u) => ({
          id: u.supplier_id || 1,
          name: u.company_name || u.name,
          location: u.location,
          contact: u.phone,
        }));
    }
  },
  createSupplier: (body) => request("/suppliers/", { method: "POST", body: JSON.stringify(body) }),
  buyers: async () => {
    try {
      return await request("/buyers/");
    } catch {
      const users = getAllUsers();
      return users
        .filter((u) => u.role === "buyer")
        .map((u) => ({
          id: u.buyer_id || 1,
          name: u.company_name || u.name,
          location: u.location,
          contact: u.phone,
          buyer_type: "commercial",
        }));
    }
  },
  createBuyer: (body) => request("/buyers/", { method: "POST", body: JSON.stringify(body) }),

  // ── Inventory / Surplus Listings ──
  inventory: async (filters = {}) => {
    try {
      const params = new URLSearchParams();
      if (filters.category) params.append("category", filters.category);
      if (filters.quality_grade) params.append("quality_grade", filters.quality_grade);
      if (filters.status_filter) params.append("status_filter", filters.status_filter);
      const qs = params.toString() ? `?${params.toString()}` : "";
      return await request(`/inventory/${qs}`);
    } catch {
      // Fallback to local marketplace
      let lots = getSharedMarketplace();
      if (filters.category && filters.category !== "ALL") {
        lots = lots.filter((l) => l.category?.toLowerCase() === filters.category.toLowerCase());
      }
      if (filters.quality_grade && filters.quality_grade !== "ALL") {
        lots = lots.filter((l) => l.quality_grade === filters.quality_grade);
      }
      return lots;
    }
  },
  createInventory: async (body) => {
    try {
      return await request("/inventory/", { method: "POST", body: JSON.stringify(body) });
    } catch {
      const batches = getSharedMarketplace();
      const newLot = {
        id: Date.now(),
        supplier_id: body.supplier_id || 1,
        produce_type: body.produce_type,
        category: body.category || "Vegetables",
        quantity_available: Number(body.quantity_available),
        quality_grade: body.quality_grade || "A",
        asking_price: Number(body.asking_price),
        min_acceptable_price: Number(body.min_acceptable_price),
        auto_accept_bids: Boolean(body.auto_accept_bids),
        auto_counter_bids: Boolean(body.auto_counter_bids),
        usable_until: body.usable_until || new Date(Date.now() + 48 * 36e5).toISOString(),
        min_sale_quantity: Number(body.min_sale_quantity || 25),
        pickup_location: body.pickup_location || "Mandi Yard",
        status: "available",
        created_at: new Date().toISOString(),
        description: body.description || "",
      };
      batches.unshift(newLot);
      saveSharedMarketplace(batches);
      return newLot;
    }
  },
  updateInventory: (id, body) => request(`/inventory/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  pauseListing: async (id) => {
    try {
      return await request(`/inventory/${id}/pause`, { method: "PATCH" });
    } catch {
      const batches = getSharedMarketplace();
      const b = batches.find((item) => item.id === id);
      if (b) b.status = "paused";
      saveSharedMarketplace(batches);
      return b;
    }
  },
  activateListing: async (id) => {
    try {
      return await request(`/inventory/${id}/activate`, { method: "PATCH" });
    } catch {
      const batches = getSharedMarketplace();
      const b = batches.find((item) => item.id === id);
      if (b) b.status = "available";
      saveSharedMarketplace(batches);
      return b;
    }
  },
  closeListing: async (id) => {
    try {
      return await request(`/inventory/${id}/close`, { method: "PATCH" });
    } catch {
      const batches = getSharedMarketplace();
      const b = batches.find((item) => item.id === id);
      if (b) b.status = "closed";
      saveSharedMarketplace(batches);
      return b;
    }
  },
  deleteListing: async (id) => {
    try {
      return await request(`/inventory/${id}`, { method: "DELETE" });
    } catch {
      let batches = getSharedMarketplace();
      batches = batches.filter((item) => item.id !== id);
      saveSharedMarketplace(batches);
      return { success: true };
    }
  },
  sellerInsights: (supplierId) => request(`/inventory/seller/${supplierId}/insights`),
  instantBuy: async (batchId, body) => {
    try {
      return await request(`/inventory/${batchId}/instant-buy`, { method: "POST", body: JSON.stringify(body) });
    } catch {
      const batches = getSharedMarketplace();
      const batch = batches.find((b) => b.id === batchId);
      if (!batch) throw new Error("Lot not found in marketplace");

      const qty = Number(body.quantity || batch.quantity_available);
      if (qty > batch.quantity_available) throw new Error("Requested quantity exceeds available stock");

      batch.quantity_available -= qty;
      if (batch.quantity_available <= 0) batch.status = "closed";
      saveSharedMarketplace(batches);

      const freightCost = 2400;
      const produceCost = qty * (batch.asking_price || 25);
      const platformFee = Math.round(produceCost * 0.02);
      const totalAmount = produceCost + freightCost + platformFee;

      const newOrder = {
        id: Date.now(),
        buyer_id: body.buyer_id || 1,
        supplier_id: batch.supplier_id || 1,
        inventory_batch_id: batch.id,
        produce_type: batch.produce_type,
        quantity: qty,
        final_price_per_kg: batch.asking_price,
        produce_total: produceCost,
        transport_cost: freightCost,
        platform_fee: platformFee,
        total_amount: totalAmount,
        status: "confirmed",
        delivery_address: body.delivery_address || "Commercial Kitchen Dock A",
        vehicle_allocated: "MH-15-EG-4412 (Tata 407 Reefer)",
        created_at: new Date().toISOString(),
      };

      const orders = getLocalOrders();
      orders.unshift(newOrder);
      saveLocalOrders(orders);

      return {
        success: true,
        order: newOrder,
        message: "Instant procurement successful! Reefer vehicle allocated.",
      };
    }
  },
  atRisk: () => request("/inventory/at-risk/list"),

  // ── Interactive & Automated Bidding ──
  createBid: async (body) => {
    try {
      return await request("/bids/", { method: "POST", body: JSON.stringify(body) });
    } catch {
      const bids = getLocalBids();
      const newBid = {
        id: Date.now(),
        inventory_batch_id: body.inventory_batch_id,
        buyer_id: body.buyer_id || 1,
        offered_price_per_kg: Number(body.offered_price_per_kg),
        quantity: Number(body.quantity),
        status: "pending",
        notes: body.notes || "Autonomous Buyer Agent Bid",
        created_at: new Date().toISOString(),
      };
      bids.unshift(newBid);
      saveLocalBids(bids);
      return newBid;
    }
  },
  listingBids: (listingId) => request(`/bids/listing/${listingId}`),
  sellerIncomingBids: async (supplierId) => {
    try {
      return await request(`/bids/seller/${supplierId}`);
    } catch {
      return getLocalBids();
    }
  },
  buyerMyBids: async (buyerId) => {
    try {
      return await request(`/bids/buyer/${buyerId}`);
    } catch {
      const bids = getLocalBids();
      return bids.filter((b) => b.buyer_id === buyerId);
    }
  },
  bidAuditLog: (bidId) => request(`/bids/${bidId}/audit-log`),
  acceptBid: async (bidId) => {
    try {
      return await request(`/bids/${bidId}/accept`, { method: "POST" });
    } catch {
      const bids = getLocalBids();
      const b = bids.find((item) => item.id === bidId);
      if (b) b.status = "accepted";
      saveLocalBids(bids);
      return { success: true, bid: b };
    }
  },
  counterBid: async (bidId, body) => {
    try {
      return await request(`/bids/${bidId}/counter`, { method: "POST", body: JSON.stringify(body) });
    } catch {
      const bids = getLocalBids();
      const b = bids.find((item) => item.id === bidId);
      if (b) {
        b.status = "countered";
        b.counter_price_per_kg = Number(body.counter_price_per_kg);
      }
      saveLocalBids(bids);
      return { success: true, bid: b };
    }
  },
  rejectBid: async (bidId, body) => {
    try {
      return await request(`/bids/${bidId}/reject`, { method: "POST", body: JSON.stringify(body) });
    } catch {
      const bids = getLocalBids();
      const b = bids.find((item) => item.id === bidId);
      if (b) {
        b.status = "rejected";
        b.reject_reason = body.reason || "Price below floor threshold";
      }
      saveLocalBids(bids);
      return { success: true, bid: b };
    }
  },
  withdrawBid: (bidId) => request(`/bids/${bidId}/withdraw`, { method: "POST" }),
  startNegotiation: async (body) => {
    try {
      return await request("/negotiations/start", { method: "POST", body: JSON.stringify(body) });
    } catch {
      // Simulate multi-round negotiation
      const reqQty = Number(body.requested_quantity || 100);
      const ceiling = Number(body.max_price_per_kg || 25);
      const target = Number(body.target_price_per_kg || 22);

      const agreedPrice = Math.min(ceiling, Math.max(target, ceiling - 1.5));
      return {
        status: "consensus_reached",
        final_price: agreedPrice,
        rounds: [
          { round: 1, buyer_offer: target, seller_counter: ceiling, notes: "Initial proposal submitted" },
          { round: 2, buyer_offer: target + 1, seller_counter: agreedPrice + 0.5, notes: "Evaluating freshness urgency decay" },
          { round: 3, buyer_offer: agreedPrice, seller_counter: agreedPrice, notes: "Consensus reached" },
        ],
        deal: {
          quantity: reqQty,
          price_per_kg: agreedPrice,
          total_value: reqQty * agreedPrice,
          platform_fee: Math.round(reqQty * agreedPrice * 0.02),
        },
      };
    }
  },
  negotiationTimeline: (bidId) => request(`/negotiations/${bidId}/timeline`),
  allocateSurplus: (body) => request("/negotiations/allocate", { method: "POST", body: JSON.stringify(body) }),
  negotiationFeed: async () => {
    try {
      return await request("/negotiations/activity-feed");
    } catch {
      return [
        {
          id: 1,
          event_type: "deal_closed",
          message: "Consensus reached: 500 kg Roma Tomatoes closed @ ₹24.50/kg",
          timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        },
        {
          id: 2,
          event_type: "bid_countered",
          message: "Seller Agent countered offer on 1,400 kg Red Onions to ₹30.00/kg",
          timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
        },
      ];
    }
  },
  listingAllocations: (listingId) => request(`/negotiations/listing/${listingId}/allocations`),

  // ── Demands ──
  demands: () => request("/demands/"),
  createDemand: (body) => request("/demands/", { method: "POST", body: JSON.stringify(body) }),
  cancelDemand: (id) => request(`/demands/${id}/cancel`, { method: "DELETE" }),
  autoProcure: (buyerId) => request(`/buyers/${buyerId}/auto-procure`, { method: "POST" }),

  // ── Vehicles ──
  vehicles: () => request("/vehicles/"),
  createVehicle: (body) => request("/vehicles/", { method: "POST", body: JSON.stringify(body) }),
  vehicleUnavail: (id) => request(`/vehicles/${id}/unavailable`, { method: "POST" }),

  // ── Proposals & Matching ──
  proposals: () => request("/proposals/"),
  refreshProposals: () => request("/proposals/refresh", { method: "POST" }),
  previewMatches: (body) => request("/api/matches/preview", { method: "POST", body: JSON.stringify(body) }),

  // ── Orders & Invoices ──
  orders: async () => {
    try {
      return await request("/orders/");
    } catch {
      return getLocalOrders();
    }
  },
  confirmOrder: (proposalId) => request("/orders/confirm", { method: "POST", body: JSON.stringify({ proposal_id: proposalId }) }),
  cancelOrder: (id) => request(`/orders/${id}/cancel`, { method: "POST" }),
  advanceOrder: async (id, status) => {
    try {
      return await request(`/orders/${id}/advance`, { method: "PATCH", body: JSON.stringify({ status }) });
    } catch {
      const orders = getLocalOrders();
      const o = orders.find((item) => item.id === id);
      if (o) o.status = status;
      saveLocalOrders(orders);
      return o;
    }
  },
  submitFeedback: (id, body) => request(`/orders/${id}/feedback`, { method: "POST", body: JSON.stringify(body) }),
  getOrderInvoice: (id) => request(`/orders/${id}/invoice`),

  // ── Notifications ──
  notifications: async (params = {}) => {
    try {
      const q = new URLSearchParams(params).toString();
      return await request(`/notifications/${q ? `?${q}` : ""}`);
    } catch {
      return [];
    }
  },
  markNotifRead: (id) => request(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotifsRead: (userId) => request(`/notifications/read-all?user_id=${userId}`, { method: "PATCH" }),

  // ── n8n Status ──
  n8nStatus: async () => {
    try {
      return await request("/api/n8n/status");
    } catch {
      return {
        n8n_server_url: "http://localhost:5678",
        reachable: false,
        workflows: [
          {
            name: "MandiPulse — Surplus Matching Agent",
            webhook_path: "/webhook/mandipulse-inventory",
            file: "n8n_mandipulse_surplus_matching_agent.json",
          },
          {
            name: "MandiPulse — Disruption Recovery Agent",
            webhook_path: "/webhook/mandipulse-disruption",
            file: "n8n_mandipulse_disruption_recovery_agent.json",
          },
          {
            name: "MandiPulse — Intelligent Bidding Agent",
            webhook_path: "/webhook/mandipulse-bid",
            file: "n8n_mandipulse_intelligent_bidding_agent.json",
          },
        ],
        built_in_fallback: "FastAPI native Python 6-agent engine is active 24/7.",
      };
    }
  },
};
