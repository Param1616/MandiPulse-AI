// Central API client with JWT Bearer authentication & full MandiPulse AI endpoints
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
    throw new Error(err.detail || "Request failed");
  }
  return res.json();
}

export const api = {
  // ── Authentication ──
  signup:           (body)        => request("/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  login:            (body)        => request("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  getMe:            ()            => request("/auth/me"),
  logout:           ()            => request("/auth/logout", { method: "POST" }),

  // ── Core & Health ──
  health:           ()            => request("/health"),
  agentCycle:       ()            => request("/agent/cycle", { method: "POST" }),
  agentEvents:      (limit = 50)  => request(`/agent/events?limit=${limit}`),

  // ── Analytics ──
  overview:         ()            => request("/analytics/overview"),

  // ── Suppliers & Buyers ──
  suppliers:        ()            => request("/suppliers/"),
  createSupplier:   (body)        => request("/suppliers/", { method: "POST", body: JSON.stringify(body) }),
  buyers:           ()            => request("/buyers/"),
  createBuyer:      (body)        => request("/buyers/", { method: "POST", body: JSON.stringify(body) }),

  // ── Inventory / Surplus Listings ──
  inventory:        (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.category) params.append("category", filters.category);
    if (filters.quality_grade) params.append("quality_grade", filters.quality_grade);
    if (filters.status_filter) params.append("status_filter", filters.status_filter);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request(`/inventory/${qs}`);
  },
  createInventory:  (body)        => request("/inventory/", { method: "POST", body: JSON.stringify(body) }),
  updateInventory:  (id, body)    => request(`/inventory/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  pauseListing:     (id)          => request(`/inventory/${id}/pause`, { method: "PATCH" }),
  activateListing:  (id)          => request(`/inventory/${id}/activate`, { method: "PATCH" }),
  closeListing:     (id)          => request(`/inventory/${id}/close`, { method: "PATCH" }),
  deleteListing:    (id)          => request(`/inventory/${id}`, { method: "DELETE" }),
  sellerInsights:   (supplierId)  => request(`/inventory/seller/${supplierId}/insights`),
  instantBuy:       (batchId, body) => request(`/inventory/${batchId}/instant-buy`, { method: "POST", body: JSON.stringify(body) }),
  atRisk:           ()            => request("/inventory/at-risk/list"),

  // ── Interactive & Automated Bidding ──
  createBid:        (body)        => request("/bids/", { method: "POST", body: JSON.stringify(body) }),
  listingBids:      (listingId)   => request(`/bids/listing/${listingId}`),
  sellerIncomingBids: (supplierId)=> request(`/bids/seller/${supplierId}`),
  buyerMyBids:      (buyerId)     => request(`/bids/buyer/${buyerId}`),
  bidAuditLog:      (bidId)       => request(`/bids/${bidId}/audit-log`),
  acceptBid:        (bidId)       => request(`/bids/${bidId}/accept`, { method: "POST" }),
  counterBid:       (bidId, body) => request(`/bids/${bidId}/counter`, { method: "POST", body: JSON.stringify(body) }),
  rejectBid:        (bidId, body) => request(`/bids/${bidId}/reject`, { method: "POST", body: JSON.stringify(body) }),
  withdrawBid:      (bidId)       => request(`/bids/${bidId}/withdraw`, { method: "POST" }),
  startNegotiation: (body)        => request("/negotiations/start", { method: "POST", body: JSON.stringify(body) }),
  negotiationTimeline: (bidId)    => request(`/negotiations/${bidId}/timeline`),
  allocateSurplus:  (body)        => request("/negotiations/allocate", { method: "POST", body: JSON.stringify(body) }),
  negotiationFeed:  ()            => request("/negotiations/activity-feed"),
  listingAllocations: (listingId) => request(`/negotiations/listing/${listingId}/allocations`),

  // ── Demands ──
  demands:          ()            => request("/demands/"),
  createDemand:     (body)        => request("/demands/", { method: "POST", body: JSON.stringify(body) }),
  cancelDemand:     (id)          => request(`/demands/${id}/cancel`, { method: "DELETE" }),
  autoProcure:      (buyerId)     => request(`/buyers/${buyerId}/auto-procure`, { method: "POST" }),

  // ── Vehicles ──
  vehicles:         ()            => request("/vehicles/"),
  createVehicle:    (body)        => request("/vehicles/", { method: "POST", body: JSON.stringify(body) }),
  vehicleUnavail:   (id)          => request(`/vehicles/${id}/unavailable`, { method: "POST" }),

  // ── Proposals & Matching ──
  proposals:        ()            => request("/proposals/"),
  refreshProposals: ()            => request("/proposals/refresh", { method: "POST" }),
  previewMatches:   (body)        => request("/api/matches/preview", { method: "POST", body: JSON.stringify(body) }),

  // ── Orders & Invoices ──
  orders:           ()            => request("/orders/"),
  confirmOrder:     (proposalId)  => request("/orders/confirm", { method: "POST", body: JSON.stringify({ proposal_id: proposalId }) }),
  cancelOrder:      (id)          => request(`/orders/${id}/cancel`, { method: "POST" }),
  advanceOrder:     (id, status)  => request(`/orders/${id}/advance`, { method: "PATCH", body: JSON.stringify({ status }) }),
  submitFeedback:   (id, body)    => request(`/orders/${id}/feedback`, { method: "POST", body: JSON.stringify(body) }),
  getOrderInvoice:  (id)          => request(`/orders/${id}/invoice`),

  // ── Notifications ──
  notifications:    (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/notifications/${q ? `?${q}` : ""}`);
  },
  markNotifRead:    (id)          => request(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotifsRead:(userId)      => request(`/notifications/read-all?user_id=${userId}`, { method: "PATCH" }),

  // ── n8n Status ──
  n8nStatus:        ()            => request("/api/n8n/status"),
};
