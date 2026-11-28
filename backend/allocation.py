"""
MandiPulse AI — Autonomous Agentic Bidding & Allocation System
Modular services:
1. BuyerAgent: Generates opening bids and counters within buyer budget ceiling.
2. SellerAgent: Freshness-Aware Urgency Strategy evaluating bids based on shelf-life and floor prices.
3. AutonomousAllocationEngine: Multi-buyer competing allocation with smart partial/split distribution,
   atomic inventory deduction, and transparent audit logging.
"""

import math
from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any, Optional
from sqlmodel import Session, select

from .models import (
    InventoryBatch, Buyer, Supplier, Bid, BidAuditLog, Order, Vehicle, User, AgentEvent
)
from .agents import (
    _haversine, estimate_eta, transport_cost, _log, _notify,
    PLATFORM_FEE_RATE, IntelligentBiddingAgent
)


# ---------------------------------------------------------------------------
# 1. Buyer Agent
# ---------------------------------------------------------------------------
class BuyerAgent:
    """
    Autonomous Buyer Agent representing a commercial kitchen, restaurant, or wholesale retailer.
    Guarantees:
    - Never bids or agrees to a price above max_price_per_kg.
    - Formulates competitive opening bids to maximize economic margin.
    """
    def __init__(
        self,
        buyer_id: int,
        name: str,
        required_quantity: float,
        max_price_per_kg: float,
        target_price_per_kg: Optional[float] = None,
        location: Optional[str] = None,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
        user_id: Optional[int] = None,
    ):
        self.buyer_id = buyer_id
        self.name = name
        self.required_quantity = float(required_quantity)
        self.max_price_per_kg = float(max_price_per_kg)
        self.target_price_per_kg = float(target_price_per_kg) if target_price_per_kg else None
        self.location = location or "Mumbai Kitchen Hub"
        self.lat = lat
        self.lng = lng
        self.user_id = user_id
        self.current_offer = 0.0

    def generate_opening_bid(self, listed_price: float, floor_price: float, hours_left: float) -> float:
        """Computes a realistic opening bid below max_price_per_kg."""
        if self.target_price_per_kg and self.target_price_per_kg <= self.max_price_per_kg:
            opening = self.target_price_per_kg
        else:
            # If shelf life is short, buyer opens more aggressively knowing seller needs clearance
            if hours_left <= 12:
                opening = round(min(self.max_price_per_kg, max(floor_price * 0.95, listed_price * 0.78)), 2)
            else:
                opening = round(min(self.max_price_per_kg, max(floor_price * 0.92, listed_price * 0.85)), 2)

        # Cap at listed price and max budget ceiling
        opening = min(opening, listed_price, self.max_price_per_kg)
        self.current_offer = opening
        return opening

    def evaluate_seller_counter(self, seller_counter: float, round_num: int) -> Dict[str, Any]:
        """
        Evaluates seller counteroffer. Never exceeds max_price_per_kg.
        Returns decision: 'accept' | 'step_up' | 'exhausted'
        """
        # If seller counter is within budget
        if seller_counter <= self.max_price_per_kg:
            delta = seller_counter - self.current_offer
            # Accept if delta is small or final round
            if delta <= 2.0 or round_num >= 4:
                self.current_offer = seller_counter
                return {
                    "decision": "accept",
                    "price": seller_counter,
                    "reason": f"Buyer Agent agrees to seller counter of ₹{seller_counter:.2f}/kg within budget ceiling of ₹{self.max_price_per_kg:.2f}/kg."
                }
            else:
                # Step up towards seller counter
                step = round(min(self.max_price_per_kg, self.current_offer + delta * 0.60), 2)
                self.current_offer = step
                return {
                    "decision": "step_up",
                    "price": step,
                    "reason": f"Buyer Agent increases offer to ₹{step:.2f}/kg (Ceiling: ₹{self.max_price_per_kg:.2f}/kg)."
                }
        else:
            # Seller counter exceeds buyer budget ceiling
            if self.current_offer < self.max_price_per_kg:
                self.current_offer = self.max_price_per_kg
                return {
                    "decision": "step_up",
                    "price": self.max_price_per_kg,
                    "reason": f"Buyer Agent steps up to maximum budget ceiling ₹{self.max_price_per_kg:.2f}/kg."
                }
            else:
                return {
                    "decision": "exhausted",
                    "price": self.current_offer,
                    "reason": f"Seller counter ₹{seller_counter:.2f}/kg exceeds buyer budget ceiling of ₹{self.max_price_per_kg:.2f}/kg. Cannot increase further."
                }


# ---------------------------------------------------------------------------
# 2. Seller Agent (Freshness-Aware Urgency Strategy)
# ---------------------------------------------------------------------------
class SellerAgent:
    """
    Autonomous Seller Agent representing a farmer, cooperative, or agricultural supplier.
    Guarantees:
    - Never accepts an offer below min_acceptable_price (floor price).
    - Freshness-Aware Urgency Strategy:
      - > 48h: Holds firm near listing price.
      - 24h - 48h: Moderate flexibility.
      - 6h - 24h: Urgent clearance mode (significant step-downs).
      - <= 6h: Critical clearance mode (accepts any offer >= floor to avoid complete food loss).
    """
    def __init__(self, batch: InventoryBatch, supplier: Supplier):
        self.batch = batch
        self.supplier = supplier
        self.listing_id = batch.id
        self.produce_type = batch.produce_type
        self.available_quantity = batch.quantity_available
        self.listed_price = batch.asking_price
        self.floor_price = batch.min_acceptable_price
        self.usable_until = batch.usable_until

    def get_hours_left(self, now: Optional[datetime] = None) -> float:
        now_utc = now or datetime.now(timezone.utc)
        exp = self.usable_until
        if exp and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if not exp:
            return 48.0
        return max(0.0, (exp - now_utc).total_seconds() / 3600.0)

    def evaluate_buyer_bid(self, buyer_offer: float, round_num: int, hours_left: float) -> Dict[str, Any]:
        """
        Evaluates a buyer bid using freshness urgency strategy.
        Returns decision: 'accept' | 'counter' | 'reject'
        """
        # Hard Guardrail 1: Floor Protection
        if buyer_offer < self.floor_price:
            # Counter with floor-protected price
            counter_target = max(self.floor_price, round(self.floor_price + (self.listed_price - self.floor_price) * 0.35, 2))
            return {
                "decision": "counter",
                "price": counter_target,
                "reason": (
                    f"Offer ₹{buyer_offer:.2f}/kg is strictly below reserve floor price ₹{self.floor_price:.2f}/kg. "
                    f"Seller Agent counters with protected price ₹{counter_target:.2f}/kg."
                )
            }

        # If buyer offer matches or exceeds listing asking price
        if buyer_offer >= self.listed_price:
            return {
                "decision": "accept",
                "price": buyer_offer,
                "reason": f"Buyer offer ₹{buyer_offer:.2f}/kg matches/exceeds listing price ₹{self.listed_price:.2f}/kg. Immediate acceptance."
            }

        # Freshness Urgency Evaluation
        if hours_left <= 6.0:
            # Critical Spoilage Risk (< 6 hours left):
            # Accept ANY offer >= floor price immediately to recover economic value and prevent food loss!
            return {
                "decision": "accept",
                "price": buyer_offer,
                "reason": (
                    f"CRITICAL SPOILAGE RISK ({hours_left:.1f}h left to expiry). "
                    f"Seller Agent accepts ₹{buyer_offer:.2f}/kg (>= floor ₹{self.floor_price:.2f}/kg) to prevent food waste."
                )
            }
        elif hours_left <= 24.0:
            # Urgent Clearance (6 - 24 hours left):
            # Proactively discount to clear stock before freshness deteriorates
            urgent_target = self.floor_price + (self.listed_price - self.floor_price) * 0.30
            if buyer_offer >= urgent_target or round_num >= 2:
                return {
                    "decision": "accept",
                    "price": buyer_offer,
                    "reason": (
                        f"URGENT CLEARANCE ({hours_left:.1f}h left). "
                        f"Seller Agent accepts ₹{buyer_offer:.2f}/kg to ensure complete stock recovery."
                    )
                }
            else:
                step_down = (self.listed_price - buyer_offer) * 0.50
                counter_price = round(max(self.floor_price, self.listed_price - step_down), 2)
                return {
                    "decision": "counter",
                    "price": counter_price,
                    "reason": f"Urgent clearance counter: ₹{counter_price:.2f}/kg (Floor: ₹{self.floor_price:.2f}/kg)."
                }
        else:
            # Fresh stock (> 24 hours left):
            # Hold closer to listing price, stepping down gradually per round
            if buyer_offer >= self.listed_price * 0.94 or round_num >= 3:
                return {
                    "decision": "accept",
                    "price": buyer_offer,
                    "reason": f"Offer ₹{buyer_offer:.2f}/kg is within acceptable margin of listed ₹{self.listed_price:.2f}/kg. Deal accepted."
                }
            else:
                discount_ratio = 0.35 * (round_num / 2.0)
                counter_price = round(max(self.floor_price, self.listed_price - (self.listed_price - buyer_offer) * discount_ratio), 2)
                return {
                    "decision": "counter",
                    "price": counter_price,
                    "reason": f"Seller Agent counters at ₹{counter_price:.2f}/kg (Hours left: {hours_left:.1f}h)."
                }


# ---------------------------------------------------------------------------
# 3. Autonomous Allocation Engine
# ---------------------------------------------------------------------------
class AutonomousAllocationEngine:
    """
    Autonomous multi-buyer negotiation & split allocation engine.
    1. Handles competing buyer agents bidding on the same surplus lot.
    2. Runs round-by-round negotiations using freshness urgency.
    3. Multi-Factor Scoring (Offer Price > Location Proximity > Quantity Fit).
    4. Smart Partial / Split Allocation:
       If Buyer A wants 60kg and Buyer B wants 40kg from 100kg stock, both get allocated.
    5. Atomic inventory reservations & cold-chain vehicle allocation.
    6. Complete database audit logging.
    """

    @classmethod
    def run_competing_allocation(
        cls,
        db: Session,
        listing_id: int,
        competing_buyers: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """
        Executes autonomous negotiation and allocation for a listing.
        competing_buyers: List of dicts with:
        [
            { "buyer_id": 1, "requested_quantity": 60, "max_price_per_kg": 25.0, "target_price_per_kg": 21.0 },
            { "buyer_id": 2, "requested_quantity": 40, "max_price_per_kg": 23.0, "target_price_per_kg": 20.0 },
        ]
        """
        batch = db.get(InventoryBatch, listing_id)
        if not batch:
            raise ValueError(f"Listing #{listing_id} not found")

        now_utc = datetime.now(timezone.utc)
        exp = batch.usable_until
        if exp and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)

        # Check if already expired
        if exp and exp < now_utc:
            batch.status = "expired"
            db.add(batch)
            db.commit()
            _log(db, "batch_expired", "allocation_engine", f"Listing #{listing_id} expired and cannot accept bids.", entity_id=listing_id, entity_type="batch")
            return {
                "deal_closed": False,
                "status": "expired",
                "message": f"Listing #{listing_id} ({batch.produce_type}) expired on {exp.isoformat()}.",
                "total_available": 0.0,
                "total_allocated": 0.0,
                "remaining_stock": 0.0,
                "winning_allocations": [],
                "outbid_buyers": [],
                "timeline": [],
            }

        supplier = db.get(Supplier, batch.supplier_id)
        if not supplier:
            raise ValueError(f"Supplier #{batch.supplier_id} not found")

        seller_agent = SellerAgent(batch, supplier)
        hours_left = seller_agent.get_hours_left(now_utc)

        # Prepare Buyer Agents
        buyer_agents: List[BuyerAgent] = []
        if competing_buyers:
            for b_data in competing_buyers:
                b_model = db.get(Buyer, b_data["buyer_id"])
                if not b_model:
                    continue
                buyer_user = db.exec(select(User).where(User.buyer_id == b_model.id)).first()
                b_agent = BuyerAgent(
                    buyer_id=b_model.id,
                    name=b_model.name,
                    required_quantity=float(b_data["requested_quantity"]),
                    max_price_per_kg=float(b_data["max_price_per_kg"]),
                    target_price_per_kg=b_data.get("target_price_per_kg"),
                    location=b_model.location,
                    lat=b_model.lat,
                    lng=b_model.lng,
                    user_id=buyer_user.id if buyer_user else None,
                )
                buyer_agents.append(b_agent)
        else:
            # If not explicitly provided, load all pending bids on this listing
            existing_bids = db.exec(
                select(Bid).where(Bid.listing_id == listing_id, Bid.status.in_(["pending", "negotiating", "countered"]))
            ).all()
            for b in existing_bids:
                b_model = db.get(Buyer, b.buyer_id)
                if not b_model:
                    continue
                b_agent = BuyerAgent(
                    buyer_id=b_model.id,
                    name=b_model.name,
                    required_quantity=b.requested_quantity,
                    max_price_per_kg=b.max_budget or (b.offered_price_per_kg * 1.15),
                    target_price_per_kg=b.offered_price_per_kg,
                    location=b.delivery_location or b_model.location,
                    lat=b_model.lat,
                    lng=b_model.lng,
                    user_id=b.buyer_user_id,
                )
                buyer_agents.append(b_agent)

        if not buyer_agents:
            return {
                "deal_closed": False,
                "status": "no_buyers",
                "message": "No active buyer agents competing for this listing.",
                "total_available": batch.quantity_available,
                "total_allocated": 0.0,
                "remaining_stock": batch.quantity_available,
                "winning_allocations": [],
                "outbid_buyers": [],
                "timeline": [],
            }

        # -------------------------------------------------------------------
        # Phase 1: Round-by-Round Autonomous Negotiation per Buyer Agent
        # -------------------------------------------------------------------
        negotiated_results = []
        timeline = []

        for b_agent in buyer_agents:
            dist = 80.0
            if supplier.lat and supplier.lng and b_agent.lat and b_agent.lng:
                dist = _haversine(supplier.lat, supplier.lng, b_agent.lat, b_agent.lng)

            # Create or update persistent Bid record
            bid = Bid(
                listing_id=listing_id,
                buyer_id=b_agent.buyer_id,
                buyer_user_id=b_agent.user_id,
                requested_quantity=b_agent.required_quantity,
                offered_price_per_kg=b_agent.generate_opening_bid(batch.asking_price, batch.min_acceptable_price, hours_left),
                total_offer_value=round(b_agent.current_offer * b_agent.required_quantity, 2),
                max_budget=b_agent.max_price_per_kg,
                status="negotiating",
                created_at=now_utc,
                updated_at=now_utc,
            )
            db.add(bid)
            db.commit()
            db.refresh(bid)

            # Check floor guardrail: If buyer max price is below seller floor, deal is impossible
            if b_agent.max_price_per_kg < batch.min_acceptable_price:
                reason = (
                    f"Buyer ceiling ₹{b_agent.max_price_per_kg:.2f}/kg is strictly lower than seller floor "
                    f"₹{batch.min_acceptable_price:.2f}/kg. Protected by seller floor."
                )
                bid.status = "rejected"
                bid.rejection_reason = reason
                db.add(bid)
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action="rejected_below_floor",
                    actor_role="ai_agent",
                    actor_name="Allocation Engine",
                    details=reason,
                ))
                db.commit()
                timeline.append({
                    "buyer": b_agent.name,
                    "round": 1,
                    "action": "Rejected",
                    "price": b_agent.max_price_per_kg,
                    "message": reason,
                })
                continue

            # Run up to 4 negotiation rounds
            deal_reached = False
            agreed_price = None

            for r in range(1, 5):
                # 1. Buyer Offer
                buyer_msg = (
                    f"Round {r}: Buyer Agent ({b_agent.name}) offers ₹{b_agent.current_offer:.2f}/kg "
                    f"for {b_agent.required_quantity}kg (Budget ceiling: ₹{b_agent.max_price_per_kg:.2f}/kg)."
                )
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action=f"round_{r}_offer",
                    actor_role="buyer_agent",
                    actor_name=f"Buyer Agent ({b_agent.name})",
                    details=buyer_msg,
                ))
                timeline.append({
                    "buyer": b_agent.name,
                    "round": r,
                    "actor": f"Buyer Agent ({b_agent.name})",
                    "action": "Offer",
                    "price": b_agent.current_offer,
                    "message": buyer_msg,
                })

                # 2. Seller Agent Freshness-Aware Evaluation
                seller_eval = seller_agent.evaluate_buyer_bid(b_agent.current_offer, r, hours_left)

                if seller_eval["decision"] == "accept":
                    deal_reached = True
                    agreed_price = b_agent.current_offer
                    db.add(BidAuditLog(
                        bid_id=bid.id,
                        action=f"round_{r}_accepted",
                        actor_role="seller_agent",
                        actor_name="Seller Agent",
                        details=seller_eval["reason"],
                    ))
                    timeline.append({
                        "buyer": b_agent.name,
                        "round": r,
                        "actor": "Seller Agent",
                        "action": "Accepted",
                        "price": agreed_price,
                        "message": seller_eval["reason"],
                    })
                    break
                else:
                    seller_counter = seller_eval["price"]
                    bid.counter_price_per_kg = seller_counter
                    db.add(BidAuditLog(
                        bid_id=bid.id,
                        action=f"round_{r}_counter",
                        actor_role="seller_agent",
                        actor_name="Seller Agent",
                        details=seller_eval["reason"],
                    ))
                    timeline.append({
                        "buyer": b_agent.name,
                        "round": r,
                        "actor": "Seller Agent",
                        "action": "Counter",
                        "price": seller_counter,
                        "message": seller_eval["reason"],
                    })

                    # 3. Buyer Agent evaluates counter
                    buyer_eval = b_agent.evaluate_seller_counter(seller_counter, r)
                    if buyer_eval["decision"] == "accept":
                        deal_reached = True
                        agreed_price = buyer_eval["price"]
                        db.add(BidAuditLog(
                            bid_id=bid.id,
                            action=f"round_{r}_buyer_accept",
                            actor_role="buyer_agent",
                            actor_name=f"Buyer Agent ({b_agent.name})",
                            details=buyer_eval["reason"],
                        ))
                        timeline.append({
                            "buyer": b_agent.name,
                            "round": r,
                            "actor": f"Buyer Agent ({b_agent.name})",
                            "action": "Accepted",
                            "price": agreed_price,
                            "message": buyer_eval["reason"],
                        })
                        break
                    elif buyer_eval["decision"] == "exhausted":
                        break

            db.commit()

            # Record qualified negotiated offer if >= floor price
            final_price = agreed_price if deal_reached else (b_agent.current_offer if b_agent.current_offer >= batch.min_acceptable_price else None)
            if final_price and final_price >= batch.min_acceptable_price and final_price <= b_agent.max_price_per_kg:
                negotiated_results.append({
                    "buyer_agent": b_agent,
                    "bid": bid,
                    "agreed_price": final_price,
                    "requested_quantity": b_agent.required_quantity,
                    "distance_km": dist,
                })
            else:
                bid.status = "rejected"
                bid.rejection_reason = "Price did not converge above seller floor."
                db.add(bid)
                db.commit()

        # -------------------------------------------------------------------
        # Phase 2: Multi-Factor Scoring & Ranking
        # -------------------------------------------------------------------
        # Scoring: (Offer Price * 100) - (Distance * 0.5)
        for res in negotiated_results:
            price_score = res["agreed_price"] * 100.0
            proximity_penalty = res["distance_km"] * 0.5
            res["score"] = round(price_score - proximity_penalty, 2)

        # Sort ranked buyers descending by score (Highest offer price prioritized)
        negotiated_results.sort(key=lambda x: x["score"], reverse=True)

        # -------------------------------------------------------------------
        # Phase 3: Smart Partial / Split Allocation
        # -------------------------------------------------------------------
        remaining_stock = float(batch.quantity_available)
        winning_allocations = []
        outbid_buyers = []

        for item in negotiated_results:
            b_agent: BuyerAgent = item["buyer_agent"]
            bid: Bid = item["bid"]
            agreed_p: float = item["agreed_price"]
            req_qty: float = item["requested_quantity"]

            if remaining_stock <= 0:
                # Stock exhausted by higher-ranked bidders
                bid.status = "outbid"
                bid.rejection_reason = "Outbid: Listing fully allocated to higher-scoring buyers."
                db.add(bid)
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action="outbid",
                    actor_role="ai_agent",
                    actor_name="Allocation Engine",
                    details=f"Outbid: Remaining surplus was completely allocated to higher-ranked buyers.",
                ))
                outbid_buyers.append({
                    "buyer_name": b_agent.name,
                    "requested_quantity": req_qty,
                    "offered_price": agreed_p,
                    "status": "outbid",
                    "reason": "Stock allocated to higher-scoring buyers",
                })
            else:
                # Partial or Full Allocation
                allocated_qty = min(req_qty, remaining_stock)
                remaining_stock = round(remaining_stock - allocated_qty, 2)
                is_partial = (allocated_qty < req_qty)

                # Atomically accept bid and confirm order via IntelligentBiddingAgent
                order = IntelligentBiddingAgent.accept_bid(
                    db,
                    bid_id=bid.id,
                    actor_role="ai_agent",
                    actor_name="Autonomous Allocation Engine",
                    agreed_price=agreed_p,
                    agreed_quantity=allocated_qty,
                )

                alloc_msg = (
                    f"ALLOCATION CONFIRMED: {allocated_qty}kg allocated to {b_agent.name} @ ₹{agreed_p:.2f}/kg. "
                    f"Order #{order.id} confirmed with cold-chain transit."
                )
                if is_partial:
                    alloc_msg += f" (Partial allocation: {allocated_qty}kg of {req_qty}kg requested)."

                timeline.append({
                    "buyer": b_agent.name,
                    "round": "Allocation",
                    "actor": "Autonomous Allocation Engine",
                    "action": "Allocated",
                    "price": agreed_p,
                    "message": alloc_msg,
                })

                winning_allocations.append({
                    "buyer_id": b_agent.buyer_id,
                    "buyer_name": b_agent.name,
                    "allocated_quantity": allocated_qty,
                    "requested_quantity": req_qty,
                    "agreed_price": agreed_p,
                    "is_partial": is_partial,
                    "order_id": order.id,
                    "gross_value": round(allocated_qty * agreed_p, 2),
                    "vehicle_id": order.vehicle_id,
                })

        db.commit()

        # Update final batch status
        db.refresh(batch)
        if batch.quantity_available <= 0:
            batch.status = "sold"
            db.add(batch)
            db.commit()

        # Master Agent Event
        total_allocated = sum(w["allocated_quantity"] for w in winning_allocations)
        _log(
            db,
            event_type="allocation_completed",
            agent="allocation_engine",
            summary=(
                f"ALLOCATION COMPLETED for #{listing_id} ({batch.produce_type}): "
                f"{total_allocated}kg distributed across {len(winning_allocations)} buyer(s). Remaining: {batch.quantity_available}kg."
            ),
            entity_id=listing_id,
            entity_type="batch",
        )

        return {
            "deal_closed": len(winning_allocations) > 0,
            "status": "completed",
            "listing_id": listing_id,
            "produce_type": batch.produce_type,
            "total_available": round(total_allocated + batch.quantity_available, 2),
            "total_allocated": total_allocated,
            "remaining_stock": batch.quantity_available,
            "winning_allocations": winning_allocations,
            "outbid_buyers": outbid_buyers,
            "timeline": timeline,
        }
