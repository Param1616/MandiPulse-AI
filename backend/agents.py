"""
MandiPulse AI – Agentic Multi-Agent System & Logistics Engine

Contains the 6 platform agents:
  1. SurplusMonitoringAgent (InventoryAgent) – scans shelf life, tracks spoilage risk, generates urgency discounts
  2. BuyerMatchingAgent (MatchingAgent)       – multi-factor matching, proportional batch splitting across buyers
  3. IntelligentBiddingAgent                – evaluates offers, enforces price floors, automated counteroffers & auto-acceptance
  4. LogisticsPlanningAgent (LogisticsAgent) – vehicle allocation, cold-chain checks, distance/ETA calculations
  5. RecoveryAgent                          – replans upon breakdown or cancellations
  6. CoordinatorAgent                       – orchestrates workflows, audit trails, and transaction settlement
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Dict, Any

from sqlmodel import Session, select

from .models import (
    InventoryBatch, DemandRequest, MatchProposal, Order,
    Vehicle, Supplier, Buyer, AgentEvent, Bid, BidAuditLog, Notification, User
)


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
PLATFORM_FEE_RATE = 0.02          # 2% of gross sale value
AVG_SPEED_KM_PER_H = 50           # assumed average road speed
LOADING_BUFFER_H = 0.5            # loading / unloading time in hours
FRESHNESS_RISK_THRESHOLD_H = 6    # hours left → "critical"
FRESHNESS_WARN_THRESHOLD_H = 24   # hours left → "urgent"


# ---------------------------------------------------------------------------
# Geo helpers (Haversine)
# ---------------------------------------------------------------------------
def _haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return distance in km between two lat/lng points."""
    R = 6371  # Earth radius km
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def estimate_eta(distance_km: float) -> timedelta:
    """Return estimated travel time including loading buffer."""
    travel_h = distance_km / AVG_SPEED_KM_PER_H + LOADING_BUFFER_H
    return timedelta(hours=travel_h)


def transport_cost(distance_km: float, cost_per_km: float) -> float:
    return round(distance_km * cost_per_km, 2)


def _log(db: Session, event_type: str, agent: str, summary: str,
         entity_id: Optional[int] = None, entity_type: Optional[str] = None,
         prev: Optional[str] = None, nxt: Optional[str] = None, reason: Optional[str] = None):
    ev = AgentEvent(
        event_type=event_type, agent=agent, summary=summary,
        entity_id=entity_id, entity_type=entity_type,
        previous_state=prev, new_state=nxt, reason=reason,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


def _notify(db: Session, user_id: int, role: str, title: str, message: str,
            notif_type: str = "info", link: Optional[str] = None):
    """Deliver persistent notification to a user."""
    notif = Notification(
        user_id=user_id,
        role=role,
        title=title,
        message=message,
        type=notif_type,
        link=link,
    )
    db.add(notif)
    db.commit()
    return notif


# ---------------------------------------------------------------------------
# 1. Agent 1: Surplus Monitoring Agent (InventoryAgent)
# ---------------------------------------------------------------------------
class InventoryAgent:
    """Scans available batches, flags at-risk inventory, and generates pricing recommendations."""

    @staticmethod
    def get_at_risk(db: Session) -> List[Dict[str, Any]]:
        now = datetime.now(timezone.utc)
        batches = db.exec(
            select(InventoryBatch).where(InventoryBatch.status == "available")
        ).all()

        at_risk = []
        for b in batches:
            remaining_h = (b.usable_until - now).total_seconds() / 3600
            if remaining_h <= 0:
                risk = "expired"
            elif remaining_h <= FRESHNESS_RISK_THRESHOLD_H:
                risk = "critical"
            elif remaining_h <= FRESHNESS_WARN_THRESHOLD_H:
                risk = "urgent"
            else:
                risk = "low"

            if risk in ("critical", "urgent", "expired"):
                at_risk.append({
                    "batch": b,
                    "batch_id": b.id,
                    "produce_type": b.produce_type,
                    "category": b.category,
                    "quantity_available": b.quantity_available,
                    "asking_price": b.asking_price,
                    "min_acceptable_price": b.min_acceptable_price,
                    "quality_grade": b.quality_grade,
                    "risk_level": risk,
                    "hours_remaining": max(0, remaining_h),
                    "value_at_risk": round(b.quantity_available * b.asking_price, 2),
                })

        order_map = {"expired": 0, "critical": 1, "urgent": 2}
        at_risk.sort(key=lambda x: order_map.get(x["risk_level"], 99))
        return at_risk

    @staticmethod
    def mark_expired(db: Session):
        """Auto-expire batches whose usable_until has passed."""
        now = datetime.now(timezone.utc)
        batches = db.exec(
            select(InventoryBatch).where(
                InventoryBatch.status == "available",
                InventoryBatch.usable_until <= now,
            )
        ).all()
        for b in batches:
            prev = b.status
            b.status = "expired"
            db.add(b)
            _log(db, "batch_expired", "inventory", f"Batch #{b.id} ({b.produce_type}) expired",
                 entity_id=b.id, entity_type="batch", prev=prev, nxt="expired")
        if batches:
            db.commit()
        return len(batches)

    @staticmethod
    def get_seller_insights(db: Session, supplier_id: int) -> Dict[str, Any]:
        """AI seller insights: recommendations for competitive prices, spoilage discounts, and suitable buyers."""
        now = datetime.now(timezone.utc)
        my_batches = db.exec(
            select(InventoryBatch).where(
                InventoryBatch.supplier_id == supplier_id,
                InventoryBatch.status == "available"
            )
        ).all()

        demands = db.exec(
            select(DemandRequest).where(DemandRequest.status.in_(["open", "partially_fulfilled"]))
        ).all()
        buyers = {b.id: b for b in db.exec(select(Buyer)).all()}

        recommendations = []
        spoilage_risks = []

        for b in my_batches:
            remaining_h = max(0, (b.usable_until - now).total_seconds() / 3600)
            
            # Urgent discount recommendation within seller floor price
            if remaining_h <= 12:
                discount_pct = 20.0 if remaining_h <= 6 else 12.0
                target_discounted_price = round(b.asking_price * (1 - discount_pct / 100), 2)
                safe_discounted_price = max(b.min_acceptable_price, target_discounted_price)
                
                spoilage_risks.append({
                    "batch_id": b.id,
                    "produce_type": b.produce_type,
                    "quantity_kg": b.quantity_available,
                    "hours_left": round(remaining_h, 1),
                    "current_price": b.asking_price,
                    "floor_price": b.min_acceptable_price,
                    "recommended_price": safe_discounted_price,
                    "recommended_discount_pct": round(((b.asking_price - safe_discounted_price) / b.asking_price) * 100, 1),
                    "reason": f"Only {round(remaining_h, 1)}h shelf-life remaining. Quick price reduction to ₹{safe_discounted_price}/kg secures immediate buyer pickup before total spoilage.",
                })

            # Check buyers actively looking for this produce
            matching_demands = [d for d in demands if d.produce_type == b.produce_type]
            for d in matching_demands:
                buyer_obj = buyers.get(d.buyer_id)
                buyer_name = buyer_obj.name if buyer_obj else f"Buyer #{d.buyer_id}"
                recommendations.append({
                    "batch_id": b.id,
                    "produce_type": b.produce_type,
                    "buyer_id": d.buyer_id,
                    "buyer_name": buyer_name,
                    "buyer_type": buyer_obj.buyer_type if buyer_obj else "Commercial",
                    "demanded_quantity": d.quantity_required - d.quantity_fulfilled,
                    "buyer_max_price": d.maximum_price,
                    "seller_asking_price": b.asking_price,
                    "fit_reason": f"{buyer_name} has open demand for {d.quantity_required}kg @ max ₹{d.maximum_price}/kg with delivery by {d.delivery_deadline.strftime('%d %b %H:%M')}.",
                })

        return {
            "spoilage_risks": spoilage_risks,
            "buyer_matches": recommendations[:5],
            "total_active_listings": len(my_batches),
        }


# ---------------------------------------------------------------------------
# 2. Agent 2: Buyer Matching Agent (MatchingAgent)
# ---------------------------------------------------------------------------
class MatchingAgent:
    """Generates ranked, multi-buyer proportional match proposals."""

    @staticmethod
    def _freshness_score(batch: InventoryBatch, demand: DemandRequest) -> float:
        now = datetime.now(timezone.utc)
        hours_left = (batch.usable_until - now).total_seconds() / 3600
        if hours_left <= 0:
            return 0.0
        return min(1.0, 1 - (hours_left / 168))

    @staticmethod
    def _value_score(batch: InventoryBatch, demand: DemandRequest) -> float:
        qty = min(batch.quantity_available, demand.quantity_required)
        gross = qty * batch.asking_price
        return min(1.0, gross / 50000)

    @staticmethod
    def _transport_efficiency(distance_km: float) -> float:
        return max(0.0, 1 - (distance_km / 500))

    @staticmethod
    def _compatibility(batch: InventoryBatch, demand: DemandRequest) -> bool:
        acceptable_grades = [g.strip() for g in demand.quality_requirement.split(",")]
        if batch.quality_grade not in acceptable_grades:
            return False
        if batch.asking_price > demand.maximum_price:
            return False
        if batch.produce_type.lower() != demand.produce_type.lower():
            return False
        qty = min(batch.quantity_available, demand.quantity_required)
        if qty < batch.min_sale_quantity:
            return False
        return True

    @classmethod
    def run(cls, db: Session, persist: bool = True) -> List[MatchProposal]:
        now = datetime.now(timezone.utc)
        batches = db.exec(
            select(InventoryBatch).where(
                InventoryBatch.status == "available",
                InventoryBatch.usable_until > now,
            )
        ).all()
        demands = db.exec(
            select(DemandRequest).where(DemandRequest.status.in_(["open", "partially_fulfilled"]))
        ).all()

        suppliers = {s.id: s for s in db.exec(select(Supplier)).all()}
        buyers = {b.id: b for b in db.exec(select(Buyer)).all()}
        vehicles = db.exec(select(Vehicle).where(Vehicle.status == "available")).all()

        results: List[MatchProposal] = []
        existing_pairs = set(
            (p.batch_id, p.demand_id)
            for p in db.exec(
                select(MatchProposal).where(MatchProposal.status == "pending")
            ).all()
        )

        for batch in batches:
            sup = suppliers.get(batch.supplier_id)
            remaining_batch_qty = batch.quantity_available
            feasible = []

            for demand in demands:
                if (batch.id, demand.id) in existing_pairs:
                    continue
                unfilled = demand.quantity_required - demand.quantity_fulfilled
                if unfilled <= 0:
                    continue
                if not cls._compatibility(batch, demand):
                    continue

                buy = buyers.get(demand.buyer_id)
                dist = 80.0
                if sup and buy and sup.lat and buy.lat:
                    dist = _haversine(sup.lat, sup.lng, buy.lat, buy.lng)

                best_vehicle = None
                for v in vehicles:
                    if v.capacity_kg >= min(remaining_batch_qty, unfilled):
                        if best_vehicle is None or v.cost_per_km < best_vehicle.cost_per_km:
                            best_vehicle = v
                if not best_vehicle:
                    continue

                eta_td = estimate_eta(dist)
                estimated_arrival = now + eta_td
                if estimated_arrival > batch.usable_until or estimated_arrival > demand.delivery_deadline:
                    continue

                feasible.append({
                    "demand": demand,
                    "unfilled": unfilled,
                    "dist": dist,
                    "best_vehicle": best_vehicle,
                    "buy": buy,
                })

            if not feasible:
                continue

            total_unfilled = sum(f["unfilled"] for f in feasible)
            for f in feasible:
                if remaining_batch_qty <= 0:
                    break
                demand = f["demand"]
                share = (f["unfilled"] / total_unfilled) * batch.quantity_available
                qty = round(min(share, f["unfilled"], remaining_batch_qty), 2)
                if qty < batch.min_sale_quantity:
                    continue

                remaining_batch_qty -= qty
                dist = f["dist"]
                best_vehicle = f["best_vehicle"]
                t_cost = transport_cost(dist, best_vehicle.cost_per_km)
                gross = round(qty * batch.asking_price, 2)
                fee = round(gross * PLATFORM_FEE_RATE, 2)
                proceeds = round(gross - t_cost - fee, 2)

                score = (
                    0.30 * cls._freshness_score(batch, demand)
                    + 0.25 * cls._value_score(batch, demand)
                    + 0.25 * cls._transport_efficiency(dist)
                    + 0.20 * min(1.0, qty / demand.quantity_required)
                )

                proposal = MatchProposal(
                    batch_id=batch.id,
                    demand_id=demand.id,
                    proposed_quantity=qty,
                    proposed_price=batch.asking_price,
                    estimated_transport_cost=t_cost,
                    platform_fee=fee,
                    supplier_proceeds=proceeds,
                    score=round(score, 4),
                    status="pending",
                )

                if persist:
                    db.add(proposal)
                    db.commit()
                    db.refresh(proposal)
                    pct = round(qty / batch.quantity_available * 100)
                    buyer_name = f["buy"].name if f["buy"] else f"Buyer #{demand.buyer_id}"
                    _log(
                        db, "match_found", "matching",
                        f"[SPLIT] {batch.produce_type} {qty}kg ({pct}%) → {buyer_name} (score {score:.2f})",
                        entity_id=proposal.id, entity_type="proposal", nxt="pending",
                    )
                results.append(proposal)

        results.sort(key=lambda p: p.score, reverse=True)
        return results

    @classmethod
    def run_for_batch(cls, db: Session, batch_id: int, persist: bool = True) -> List[MatchProposal]:
        now = datetime.now(timezone.utc)
        batch = db.get(InventoryBatch, batch_id)
        if not batch or batch.status != "available" or batch.usable_until <= now:
            return []

        demands = db.exec(
            select(DemandRequest).where(DemandRequest.status.in_(["open", "partially_fulfilled"]))
        ).all()
        suppliers = {s.id: s for s in db.exec(select(Supplier)).all()}
        buyers = {b.id: b for b in db.exec(select(Buyer)).all()}
        vehicles = db.exec(select(Vehicle).where(Vehicle.status == "available")).all()

        sup = suppliers.get(batch.supplier_id)
        remaining_batch_qty = batch.quantity_available
        feasible = []

        existing_demand_ids = set(
            p.demand_id for p in db.exec(
                select(MatchProposal).where(
                    MatchProposal.batch_id == batch_id,
                    MatchProposal.status == "pending",
                )
            ).all()
        )

        for demand in demands:
            if demand.id in existing_demand_ids:
                continue
            unfilled = demand.quantity_required - demand.quantity_fulfilled
            if unfilled <= 0:
                continue
            if not cls._compatibility(batch, demand):
                continue
            buy = buyers.get(demand.buyer_id)
            dist = 80.0
            if sup and buy and sup.lat and buy.lat:
                dist = _haversine(sup.lat, sup.lng, buy.lat, buy.lng)
            best_vehicle = None
            for v in vehicles:
                if v.capacity_kg >= min(remaining_batch_qty, unfilled):
                    if best_vehicle is None or v.cost_per_km < best_vehicle.cost_per_km:
                        best_vehicle = v
            if not best_vehicle:
                continue
            eta_td = estimate_eta(dist)
            if now + eta_td > batch.usable_until or now + eta_td > demand.delivery_deadline:
                continue
            feasible.append({"demand": demand, "unfilled": unfilled, "dist": dist, "best_vehicle": best_vehicle, "buy": buy})

        if not feasible:
            return []

        total_unfilled = sum(f["unfilled"] for f in feasible)
        results: List[MatchProposal] = []

        for f in feasible:
            if remaining_batch_qty <= 0:
                break
            demand = f["demand"]
            share = (f["unfilled"] / total_unfilled) * batch.quantity_available
            qty = round(min(share, f["unfilled"], remaining_batch_qty), 2)
            if qty < batch.min_sale_quantity:
                continue
            remaining_batch_qty -= qty

            dist = f["dist"]
            best_vehicle = f["best_vehicle"]
            t_cost = transport_cost(dist, best_vehicle.cost_per_km)
            gross = round(qty * batch.asking_price, 2)
            fee = round(gross * PLATFORM_FEE_RATE, 2)
            proceeds = round(gross - t_cost - fee, 2)
            score = (
                0.30 * cls._freshness_score(batch, demand)
                + 0.25 * cls._value_score(batch, demand)
                + 0.25 * cls._transport_efficiency(dist)
                + 0.20 * min(1.0, qty / demand.quantity_required)
            )

            proposal = MatchProposal(
                batch_id=batch.id,
                demand_id=demand.id,
                proposed_quantity=qty,
                proposed_price=batch.asking_price,
                estimated_transport_cost=t_cost,
                platform_fee=fee,
                supplier_proceeds=proceeds,
                score=round(score, 4),
                status="pending",
            )

            if persist:
                db.add(proposal)
                db.commit()
                db.refresh(proposal)
                buyer_name = f["buy"].name if f["buy"] else f"Buyer #{demand.buyer_id}"
                _log(
                    db, "match_found", "matching",
                    f"[AUTO-SPLIT] {batch.produce_type} {qty}kg → {buyer_name}",
                    entity_id=proposal.id, entity_type="proposal", nxt="pending",
                )
            results.append(proposal)

        results.sort(key=lambda p: p.score, reverse=True)
        return results


# ---------------------------------------------------------------------------
# 3. Agent 3: Intelligent Bidding Agent
# ---------------------------------------------------------------------------
class IntelligentBiddingAgent:
    """
    Evaluates buyer bids against seller minimum price floors, shelf life urgency,
    available inventory, and buyer constraints. Formulates automated recommendations
    and safe rule-based counteroffers.
    """

    @classmethod
    def evaluate_bid(cls, db: Session, bid: Bid, batch: InventoryBatch) -> Dict[str, Any]:
        """
        AI evaluation engine:
        - Recommends 'accept', 'counter', or 'reject'.
        - Provides detailed explanation for the recommendation.
        - Calculates confidence score.
        """
        now = datetime.now(timezone.utc)
        hours_left = max(0, (batch.usable_until - now).total_seconds() / 3600)
        floor_price = batch.min_acceptable_price
        asking_price = batch.asking_price
        offered_price = bid.offered_price_per_kg

        # Hard Rule: Cannot accept below seller's floor price
        if offered_price < floor_price:
            counter_target = batch.counter_price_threshold or max(floor_price, round((asking_price + floor_price) / 2, 2))
            return {
                "recommendation": "counter" if batch.auto_counter_bids else "reject",
                "confidence": 0.95,
                "reasoning": (
                    f"Offer of ₹{offered_price:.2f}/kg is below authorized reserve floor of ₹{floor_price:.2f}/kg. "
                    f"To protect seller profitability, AI recommends a counteroffer at ₹{counter_target:.2f}/kg."
                ),
                "suggested_counter_price": counter_target,
                "suggested_counter_quantity": min(bid.requested_quantity, batch.quantity_available),
            }

        # Offer meets or exceeds listing asking price
        if offered_price >= asking_price:
            return {
                "recommendation": "accept",
                "confidence": 0.99,
                "reasoning": (
                    f"Offer of ₹{offered_price:.2f}/kg meets/exceeds asking price ₹{asking_price:.2f}/kg. "
                    f"Excellent value recovery for {bid.requested_quantity}kg of {batch.produce_type}."
                ),
                "suggested_counter_price": None,
                "suggested_counter_quantity": None,
            }

        # Offer is between floor price and asking price
        pct_of_asking = (offered_price / asking_price) * 100

        # If freshness deadline is close (< 24 hours), prioritize moving surplus
        if hours_left <= 24:
            return {
                "recommendation": "accept",
                "confidence": 0.93,
                "reasoning": (
                    f"Offer of ₹{offered_price:.2f}/kg is above seller floor (₹{floor_price:.2f}/kg). "
                    f"With only {hours_left:.1f} hours of shelf life remaining, immediate acceptance prevents 100% loss from spoilage."
                ),
                "suggested_counter_price": None,
                "suggested_counter_quantity": None,
            }

        # High offer (> 90% of asking price)
        if pct_of_asking >= 90:
            return {
                "recommendation": "accept",
                "confidence": 0.91,
                "reasoning": (
                    f"Offer of ₹{offered_price:.2f}/kg represents {pct_of_asking:.1f}% of asking price. "
                    f"Clean match above reserve floor with minimal discount."
                ),
                "suggested_counter_price": None,
                "suggested_counter_quantity": None,
            }

        # Moderate offer (between 75% and 90% of asking price)
        counter_target = round((offered_price + asking_price) / 2, 2)
        return {
            "recommendation": "counter",
            "confidence": 0.87,
            "reasoning": (
                f"Offer of ₹{offered_price:.2f}/kg is viable (above floor ₹{floor_price:.2f}/kg) but below optimal target. "
                f"AI recommends countering at the midpoint ₹{counter_target:.2f}/kg to capture higher margin."
            ),
            "suggested_counter_price": counter_target,
            "suggested_counter_quantity": min(bid.requested_quantity, batch.quantity_available),
        }

    @classmethod
    def process_new_bid(cls, db: Session, bid: Bid) -> Bid:
        """
        Validates the bid, evaluates with AI, and executes automated acceptance
        or counteroffer if seller configured automated rules.
        """
        batch = db.get(InventoryBatch, bid.listing_id)
        if not batch:
            raise ValueError("Produce listing not found")

        now = datetime.now(timezone.utc)
        if batch.status not in ("available", "active"):
            raise ValueError(f"Listing is not available for bidding (status: {batch.status})")
        if batch.usable_until <= now:
            raise ValueError("This listing has expired and cannot accept bids")
        if bid.requested_quantity > batch.quantity_available:
            raise ValueError(f"Requested quantity ({bid.requested_quantity}kg) exceeds available stock ({batch.quantity_available}kg)")
        if bid.max_budget and bid.total_offer_value > bid.max_budget:
            raise ValueError(f"Offer value (₹{bid.total_offer_value}) exceeds specified maximum budget (₹{bid.max_budget})")

        # Run AI evaluation
        eval_result = cls.evaluate_bid(db, bid, batch)
        bid.ai_recommendation = eval_result["recommendation"]
        bid.ai_reasoning = eval_result["reasoning"]
        bid.ai_confidence = eval_result["confidence"]

        # Audit log for bid placement
        buyer = db.get(Buyer, bid.buyer_id)
        buyer_name = buyer.name if buyer else f"Buyer #{bid.buyer_id}"
        db.add(bid)
        db.commit()
        db.refresh(bid)

        db.add(BidAuditLog(
            bid_id=bid.id,
            action="placed",
            actor_role="buyer",
            actor_name=buyer_name,
            details=f"Buyer submitted bid: {bid.requested_quantity}kg @ ₹{bid.offered_price_per_kg}/kg (Total: ₹{bid.total_offer_value:.2f})",
        ))
        db.add(BidAuditLog(
            bid_id=bid.id,
            action="evaluated",
            actor_role="ai_agent",
            actor_name="Intelligent Bidding Agent",
            details=f"AI evaluation: {bid.ai_recommendation.upper()} (Confidence: {int(bid.ai_confidence*100)}%). {bid.ai_reasoning}",
        ))
        db.commit()

        # Check Seller Automated Rules
        hours_left = max(0, (batch.usable_until - now).total_seconds() / 3600)
        
        # 1. Automated Acceptance Rule:
        # Triggered ONLY IF seller authorized auto_accept_bids AND offer >= min_acceptable_price
        if (
            batch.auto_accept_bids
            and bid.offered_price_per_kg >= batch.min_acceptable_price
            and (eval_result["recommendation"] == "accept" or hours_left <= 12)
        ):
            try:
                cls.accept_bid(
                    db,
                    bid_id=bid.id,
                    actor_role="ai_agent",
                    actor_name="Automated Bidding Engine",
                )
                return bid
            except Exception as e:
                # Fallback to manual review if vehicle allocation or concurrent lock failed
                bid.status = "under_review"
                db.add(bid)
                db.commit()

        # 2. Automated Counteroffer Rule:
        # Triggered IF seller authorized auto_counter_bids AND recommendation is 'counter'
        elif batch.auto_counter_bids and eval_result["recommendation"] == "counter" and eval_result.get("suggested_counter_price"):
            counter_p = eval_result["suggested_counter_price"]
            bid.status = "countered"
            bid.counter_price_per_kg = counter_p
            bid.counter_quantity = eval_result["suggested_counter_quantity"] or bid.requested_quantity
            bid.counter_notes = f"Auto-counter generated within seller authorized pricing strategy: ₹{counter_p}/kg."
            bid.updated_at = datetime.now(timezone.utc)
            db.add(bid)
            db.commit()

            db.add(BidAuditLog(
                bid_id=bid.id,
                action="countered",
                actor_role="ai_agent",
                actor_name="Automated Bidding Engine",
                details=f"Automated counteroffer sent to buyer: ₹{counter_p}/kg for {bid.counter_quantity}kg.",
            ))
            db.commit()

            # Notify buyer
            buyer_user = db.get(User, bid.buyer_user_id) if bid.buyer_user_id else None
            if buyer_user:
                _notify(
                    db,
                    user_id=buyer_user.id,
                    role="buyer",
                    title="Counteroffer Received",
                    message=f"Seller counteroffered ₹{counter_p}/kg for your bid on {batch.produce_type}.",
                    notif_type="bid_countered",
                    link="/buyer",
                )

        else:
            # Mark pending for seller review
            bid.status = "pending"
            db.add(bid)
            db.commit()

            # Notify seller of incoming bid
            seller_users = db.exec(
                select(User).where(User.supplier_id == batch.supplier_id, User.role == "seller")
            ).all()
            for su in seller_users:
                _notify(
                    db,
                    user_id=su.id,
                    role="seller",
                    title="New Buyer Bid Received",
                    message=f"{buyer_name} offered ₹{bid.offered_price_per_kg}/kg for {bid.requested_quantity}kg of {batch.produce_type}.",
                    notif_type="bid_received",
                    link="/seller",
                )

        return bid

    @classmethod
    def accept_bid(
        cls,
        db: Session,
        bid_id: int,
        actor_role: str = "seller",
        actor_name: str = "Seller",
        agreed_price: Optional[float] = None,
        agreed_quantity: Optional[float] = None
    ) -> Order:
        """
        Accepts a bid, enforces that price >= min_acceptable_price, reserves inventory,
        allocates vehicle, generates a confirmed Order, and updates bid status atomically.
        """
        bid = db.get(Bid, bid_id)
        if not bid:
            raise ValueError("Bid not found")
        if bid.status not in ("pending", "countered", "under_review", "negotiating"):
            raise ValueError(f"Bid cannot be accepted in '{bid.status}' state")

        batch = db.get(InventoryBatch, bid.listing_id)
        buyer = db.get(Buyer, bid.buyer_id)
        supplier = db.get(Supplier, batch.supplier_id)

        if not batch or not buyer or not supplier:
            raise ValueError("Associated listing, buyer, or supplier not found")

        # Determine price & quantity if not explicitly provided
        if agreed_price is None:
            agreed_price = bid.counter_price_per_kg if (bid.status == "countered" and actor_role in ("buyer", "buyer_agent")) else bid.offered_price_per_kg
        if agreed_quantity is None:
            agreed_quantity = bid.counter_quantity if (bid.status == "countered" and actor_role in ("buyer", "buyer_agent") and bid.counter_quantity) else bid.requested_quantity

        # Strict financial validation: Must NEVER violate seller's floor price
        if agreed_price < batch.min_acceptable_price:
            raise ValueError(f"Violates seller protection: Agreed price ₹{agreed_price}/kg is below authorized floor ₹{batch.min_acceptable_price}/kg")

        # Strict inventory validation: Cannot oversell
        if agreed_quantity > batch.quantity_available:
            raise ValueError(f"Requested quantity ({agreed_quantity}kg) exceeds current available inventory ({batch.quantity_available}kg)")

        # Vehicle assignment & distance
        dist = 80.0
        if supplier.lat and buyer.lat and supplier.lng and buyer.lng:
            dist = _haversine(supplier.lat, supplier.lng, buyer.lat, buyer.lng)

        vehicles = db.exec(select(Vehicle).where(Vehicle.status == "available")).all()
        best_vehicle = None
        for v in vehicles:
            if (v.assigned_load_kg + agreed_quantity) <= v.capacity_kg:
                if best_vehicle is None or v.cost_per_km < best_vehicle.cost_per_km:
                    best_vehicle = v

        if not best_vehicle and vehicles:
            best_vehicle = vehicles[0]

        if not best_vehicle:
            best_vehicle = Vehicle(
                vehicle_type="Express Van",
                capacity_kg=max(1500.0, agreed_quantity * 1.5),
                current_location=supplier.location,
                cost_per_km=12.0,
                availability_start=datetime.now(timezone.utc),
                availability_end=datetime.now(timezone.utc) + timedelta(days=2),
                status="available",
            )
            db.add(best_vehicle)
            db.commit()
            db.refresh(best_vehicle)

        # Financial breakdown
        gross = round(agreed_quantity * agreed_price, 2)
        t_cost = transport_cost(dist, best_vehicle.cost_per_km)
        fee = round(gross * PLATFORM_FEE_RATE, 2)
        proceeds = round(gross - fee - t_cost, 2)
        eta = datetime.now(timezone.utc) + estimate_eta(dist)

        # Reserve inventory batch
        batch.quantity_reserved += agreed_quantity
        batch.quantity_available = round(batch.quantity_available - agreed_quantity, 2)
        if batch.quantity_available <= 0:
            batch.status = "reserved"
        db.add(batch)

        # Update vehicle assigned load
        best_vehicle.assigned_load_kg += agreed_quantity
        if best_vehicle.assigned_load_kg >= best_vehicle.capacity_kg:
            best_vehicle.status = "assigned"
        db.add(best_vehicle)

        # Create confirmed order
        order = Order(
            bid_id=bid.id,
            buyer_id=buyer.id,
            supplier_id=supplier.id,
            batch_id=batch.id,
            vehicle_id=best_vehicle.id,
            quantity=agreed_quantity,
            agreed_price=agreed_price,
            gross_value=gross,
            transport_cost=t_cost,
            platform_fee=fee,
            supplier_proceeds=proceeds,
            status="confirmed",
            confirmed_at=datetime.now(timezone.utc),
            estimated_arrival=eta,
            invoice_number=f"INV-{datetime.now().strftime('%Y%m')}-{bid.id:04d}",
        )
        db.add(order)
        db.commit()
        db.refresh(order)

        # Update bid status
        bid.status = "accepted"
        bid.order_id = order.id
        bid.updated_at = datetime.now(timezone.utc)
        db.add(bid)

        # Record audit log
        db.add(BidAuditLog(
            bid_id=bid.id,
            action="accepted",
            actor_role=actor_role,
            actor_name=actor_name,
            details=f"Bid accepted by {actor_name}. Order #{order.id} confirmed for {agreed_quantity}kg @ ₹{agreed_price}/kg. Vehicle #{best_vehicle.id} assigned.",
        ))

        # Log agent coordinator event
        _log(
            db,
            event_type="bid_accepted_order_created",
            agent="coordinator",
            summary=f"BID ACCEPTED: Order #{order.id} confirmed for {buyer.name} ({agreed_quantity}kg {batch.produce_type} @ ₹{agreed_price}/kg). Proceeds: ₹{proceeds:.2f}.",
            entity_id=order.id,
            entity_type="order",
            prev="pending",
            nxt="confirmed",
            reason=f"Accepted by {actor_name} ({actor_role})",
        )

        db.commit()

        # Send notifications to both parties
        if bid.buyer_user_id:
            _notify(
                db,
                user_id=bid.buyer_user_id,
                role="buyer",
                title="Bid Accepted! 🎉",
                message=f"Your bid for {agreed_quantity}kg {batch.produce_type} was accepted! Order #{order.id} created.",
                notif_type="bid_accepted",
                link="/buyer",
            )

        seller_users = db.exec(
            select(User).where(User.supplier_id == batch.supplier_id, User.role == "seller")
        ).all()
        for su in seller_users:
            _notify(
                db,
                user_id=su.id,
                role="seller",
                title="Order Confirmed from Bid",
                message=f"Order #{order.id} generated for {agreed_quantity}kg {batch.produce_type} @ ₹{agreed_price}/kg.",
                notif_type="order_update",
                link="/seller",
            )

        return order

    @classmethod
    def counter_bid(cls, db: Session, bid_id: int, counter_price: float,
                    counter_quantity: Optional[float], counter_notes: Optional[str],
                    actor_role: str, actor_name: str) -> Bid:
        """Sellers issue a counteroffer."""
        bid = db.get(Bid, bid_id)
        if not bid:
            raise ValueError("Bid not found")
        if bid.status not in ("pending", "under_review"):
            raise ValueError(f"Cannot counter bid in '{bid.status}' state")

        batch = db.get(InventoryBatch, bid.listing_id)
        if not batch:
            raise ValueError("Produce listing not found")

        if counter_price < batch.min_acceptable_price:
            raise ValueError(f"Counter price (₹{counter_price}/kg) cannot be below seller minimum floor (₹{batch.min_acceptable_price}/kg)")

        bid.status = "countered"
        bid.counter_price_per_kg = counter_price
        bid.counter_quantity = counter_quantity or bid.requested_quantity
        bid.counter_notes = counter_notes
        bid.updated_at = datetime.now(timezone.utc)
        db.add(bid)

        db.add(BidAuditLog(
            bid_id=bid.id,
            action="countered",
            actor_role=actor_role,
            actor_name=actor_name,
            details=f"Counteroffer issued: {bid.counter_quantity}kg @ ₹{counter_price:.2f}/kg. Notes: {counter_notes or 'None'}",
        ))
        db.commit()

        # Notify buyer
        if bid.buyer_user_id:
            _notify(
                db,
                user_id=bid.buyer_user_id,
                role="buyer",
                title="Counteroffer Received",
                message=f"Seller countered ₹{counter_price}/kg for your bid on {batch.produce_type}.",
                notif_type="bid_countered",
                link="/buyer",
            )

        return bid

    @classmethod
    def reject_bid(cls, db: Session, bid_id: int, reason: str, actor_role: str, actor_name: str) -> Bid:
        """Rejects a bid with explanation."""
        bid = db.get(Bid, bid_id)
        if not bid:
            raise ValueError("Bid not found")
        if bid.status in ("accepted", "withdrawn", "rejected"):
            raise ValueError(f"Cannot reject bid in '{bid.status}' state")

        bid.status = "rejected"
        bid.rejection_reason = reason
        bid.updated_at = datetime.now(timezone.utc)
        db.add(bid)

        db.add(BidAuditLog(
            bid_id=bid.id,
            action="rejected",
            actor_role=actor_role,
            actor_name=actor_name,
            details=f"Bid rejected by {actor_name}. Reason: {reason}",
        ))
        db.commit()

        # Notify buyer
        if bid.buyer_user_id:
            batch = db.get(InventoryBatch, bid.listing_id)
            produce = batch.produce_type if batch else "produce"
            _notify(
                db,
                user_id=bid.buyer_user_id,
                role="buyer",
                title="Bid Rejected",
                message=f"Your bid on {produce} was rejected. Reason: {reason}",
                notif_type="bid_rejected",
                link="/buyer",
            )

        return bid

    @classmethod
    def withdraw_bid(cls, db: Session, bid_id: int, actor_name: str) -> Bid:
        """Allows buyer to withdraw their pending or countered bid."""
        bid = db.get(Bid, bid_id)
        if not bid:
            raise ValueError("Bid not found")
        if bid.status not in ("pending", "countered", "under_review"):
            raise ValueError(f"Cannot withdraw bid in '{bid.status}' state")

        prev = bid.status
        bid.status = "withdrawn"
        bid.updated_at = datetime.now(timezone.utc)
        db.add(bid)

        db.add(BidAuditLog(
            bid_id=bid.id,
            action="withdrawn",
            actor_role="buyer",
            actor_name=actor_name,
            details=f"Bid withdrawn by buyer {actor_name} (previous status: {prev}).",
        ))
        db.commit()
        return bid

    @classmethod
    def run_autonomous_negotiation(
        cls,
        db: Session,
        listing_id: int,
        buyer_id: int,
        buyer_user_id: Optional[int],
        requested_quantity: float,
        buyer_max_budget: float,
        buyer_target_price: Optional[float] = None,
        delivery_preference: str = "delivery",
        delivery_location: Optional[str] = None,
        desired_delivery_date: Optional[datetime] = None,
    ) -> dict:
        """
        Executes multi-round autonomous agentic negotiation between Buyer AI Agent and Seller AI Agent.
        Guarantees:
        1. Never drops below seller's floor price (min_acceptable_price).
        2. Never exceeds buyer's maximum budget ceiling (buyer_max_budget).
        3. Real database audit log persisted for each negotiation round.
        4. Atomic order confirmation & inventory reservation upon consensus.
        """
        batch = db.get(InventoryBatch, listing_id)
        if not batch:
            raise ValueError(f"Listing #{listing_id} not found")
        if batch.status not in ("available", "active") or batch.quantity_available <= 0:
            raise ValueError(f"Listing #{listing_id} is {batch.status} with 0 available quantity")

        now_utc = datetime.now(timezone.utc)
        batch_exp = batch.usable_until
        if batch_exp and batch_exp.tzinfo is None:
            batch_exp = batch_exp.replace(tzinfo=timezone.utc)

        if batch_exp and batch_exp < now_utc:
            raise ValueError(f"Listing #{listing_id} has expired and cannot be bid on")

        buyer = db.get(Buyer, buyer_id)
        if not buyer:
            raise ValueError(f"Buyer #{buyer_id} not found")

        supplier = db.get(Supplier, batch.supplier_id)
        if not supplier:
            raise ValueError(f"Supplier #{batch.supplier_id} not found")

        actual_quantity = min(requested_quantity, batch.quantity_available)
        if actual_quantity <= 0:
            raise ValueError("Requested quantity must be positive")

        dist = 80.0
        if supplier.lat and buyer.lat and supplier.lng and buyer.lng:
            dist = _haversine(supplier.lat, supplier.lng, buyer.lat, buyer.lng)
        listed_price = batch.asking_price
        floor_price = batch.min_acceptable_price

        # Initial offer formulation
        if buyer_target_price and buyer_target_price <= buyer_max_budget:
            starting_offer = round(max(floor_price * 0.90, buyer_target_price), 2)
        else:
            starting_offer = round(min(buyer_max_budget, max(floor_price * 0.92, listed_price * 0.85)), 2)

        if starting_offer > listed_price:
            starting_offer = listed_price

        bid = Bid(
            listing_id=listing_id,
            buyer_id=buyer_id,
            buyer_user_id=buyer_user_id,
            requested_quantity=actual_quantity,
            offered_price_per_kg=starting_offer,
            total_offer_value=round(starting_offer * actual_quantity, 2),
            delivery_preference=delivery_preference,
            delivery_location=delivery_location or buyer.location,
            desired_delivery_date=desired_delivery_date,
            max_budget=buyer_max_budget,
            status="negotiating",
            created_at=now_utc,
            updated_at=now_utc,
        )
        db.add(bid)
        db.commit()
        db.refresh(bid)

        timeline = []
        deal_reached = False
        agreed_price = None
        current_buyer_offer = starting_offer

        if buyer_max_budget < floor_price:
            reason = f"Buyer budget ceiling of ₹{buyer_max_budget:.2f}/kg is strictly lower than seller floor reserve price of ₹{floor_price:.2f}/kg. Deal impossible."
            db.add(BidAuditLog(
                bid_id=bid.id,
                action="rejected",
                actor_role="ai_agent",
                actor_name="Agent Coordinator",
                details=reason,
            ))
            bid.status = "rejected"
            bid.rejection_reason = reason
            db.add(bid)
            db.commit()
            timeline.append({
                "round": 1,
                "actor": "Agent Coordinator",
                "role": "ai_agent",
                "action": "Deadlock",
                "price": buyer_max_budget,
                "message": reason,
            })
            return {
                "deal_reached": False,
                "agreed_price": None,
                "agreed_quantity": actual_quantity,
                "rounds": 1,
                "bid": bid,
                "order": None,
                "timeline": timeline,
            }

        last_r = 1
        for r in range(1, 5):
            last_r = r
            buyer_rationale = (
                f"Round {r}: Buyer AI evaluates market price ₹{listed_price}/kg, Grade '{batch.quality_grade}', "
                f"transit {dist:.1f}km. Offering ₹{current_buyer_offer:.2f}/kg (Max budget: ₹{buyer_max_budget:.2f}/kg)."
            )
            db.add(BidAuditLog(
                bid_id=bid.id,
                action=f"round_{r}_offer",
                actor_role="buyer_agent",
                actor_name="Buyer AI Agent",
                details=buyer_rationale,
            ))
            timeline.append({
                "round": r,
                "actor": "Buyer AI Agent",
                "role": "buyer_agent",
                "action": "Offer",
                "price": current_buyer_offer,
                "message": buyer_rationale,
            })

            seller_counter = listed_price
            if current_buyer_offer >= listed_price:
                seller_msg = f"Round {r}: Seller AI accepts buyer offer of ₹{current_buyer_offer:.2f}/kg (at/above listed ₹{listed_price}/kg)."
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action=f"round_{r}_accepted",
                    actor_role="seller_agent",
                    actor_name="Seller AI Agent",
                    details=seller_msg,
                ))
                timeline.append({
                    "round": r,
                    "actor": "Seller AI Agent",
                    "role": "seller_agent",
                    "action": "Accepted",
                    "price": current_buyer_offer,
                    "message": seller_msg,
                })
                deal_reached = True
                agreed_price = current_buyer_offer
                break

            elif current_buyer_offer >= floor_price:
                if (
                    batch.auto_accept_bids
                    or current_buyer_offer >= listed_price * 0.95
                    or r >= 3
                    or (current_buyer_offer - floor_price) / max(0.1, listed_price - floor_price) >= 0.70
                ):
                    seller_msg = (
                        f"Round {r}: Seller AI approves ₹{current_buyer_offer:.2f}/kg. Above floor (₹{floor_price}/kg) "
                        f"and within acceptable margin."
                    )
                    db.add(BidAuditLog(
                        bid_id=bid.id,
                        action=f"round_{r}_accepted",
                        actor_role="seller_agent",
                        actor_name="Seller AI Agent",
                        details=seller_msg,
                    ))
                    timeline.append({
                        "round": r,
                        "actor": "Seller AI Agent",
                        "role": "seller_agent",
                        "action": "Accepted",
                        "price": current_buyer_offer,
                        "message": seller_msg,
                    })
                    deal_reached = True
                    agreed_price = current_buyer_offer
                    break
                else:
                    step_down = (listed_price - current_buyer_offer) * 0.40 * (r / 2.0)
                    seller_counter = round(max(floor_price, listed_price - step_down), 2)
                    seller_msg = (
                        f"Round {r}: Seller AI counters at ₹{seller_counter:.2f}/kg (Floor: ₹{floor_price}/kg, "
                        f"List: ₹{listed_price}/kg)."
                    )
                    bid.counter_price_per_kg = seller_counter
                    db.add(BidAuditLog(
                        bid_id=bid.id,
                        action=f"round_{r}_counter",
                        actor_role="seller_agent",
                        actor_name="Seller AI Agent",
                        details=seller_msg,
                    ))
                    timeline.append({
                        "round": r,
                        "actor": "Seller AI Agent",
                        "role": "seller_agent",
                        "action": "Counter",
                        "price": seller_counter,
                        "message": seller_msg,
                    })
            else:
                seller_counter = round(max(floor_price, listed_price * 0.90), 2)
                seller_msg = (
                    f"Round {r}: Offer ₹{current_buyer_offer:.2f}/kg is below floor price ₹{floor_price:.2f}/kg. "
                    f"Seller AI counters with floor-protected ₹{seller_counter:.2f}/kg."
                )
                bid.counter_price_per_kg = seller_counter
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action=f"round_{r}_counter",
                    actor_role="seller_agent",
                    actor_name="Seller AI Agent",
                    details=seller_msg,
                ))
                timeline.append({
                    "round": r,
                    "actor": "Seller AI Agent",
                    "role": "seller_agent",
                    "action": "Counter",
                    "price": seller_counter,
                    "message": seller_msg,
                })

            if seller_counter <= current_buyer_offer:
                deal_reached = True
                agreed_price = current_buyer_offer
                break

            if seller_counter <= buyer_max_budget:
                delta = seller_counter - current_buyer_offer
                if delta <= 2.0 or r >= 4:
                    buyer_accept_msg = f"Round {r}: Buyer AI accepts seller counter ₹{seller_counter:.2f}/kg within budget."
                    db.add(BidAuditLog(
                        bid_id=bid.id,
                        action=f"round_{r}_buyer_accept",
                        actor_role="buyer_agent",
                        actor_name="Buyer AI Agent",
                        details=buyer_accept_msg,
                    ))
                    timeline.append({
                        "round": r,
                        "actor": "Buyer AI Agent",
                        "role": "buyer_agent",
                        "action": "Accepted",
                        "price": seller_counter,
                        "message": buyer_accept_msg,
                    })
                    deal_reached = True
                    agreed_price = seller_counter
                    break
                else:
                    next_offer = round(min(buyer_max_budget, current_buyer_offer + delta * 0.60), 2)
                    current_buyer_offer = next_offer
            else:
                if current_buyer_offer < buyer_max_budget:
                    current_buyer_offer = buyer_max_budget
                elif r >= 4:
                    break

        db.commit()

        if deal_reached and agreed_price is not None:
            order = cls.accept_bid(
                db,
                bid_id=bid.id,
                actor_role="ai_agent",
                actor_name="Autonomous Negotiation Engine",
                agreed_price=agreed_price,
                agreed_quantity=actual_quantity,
            )
            return {
                "deal_reached": True,
                "agreed_price": agreed_price,
                "agreed_quantity": actual_quantity,
                "rounds": last_r,
                "bid": bid,
                "order": order,
                "timeline": timeline,
            }
        else:
            if current_buyer_offer >= floor_price and current_buyer_offer <= buyer_max_budget:
                clearance_msg = f"Final Clearance: Seller AI agrees to sell at ₹{current_buyer_offer:.2f}/kg to prevent surplus spoilage."
                db.add(BidAuditLog(
                    bid_id=bid.id,
                    action="clearance_accepted",
                    actor_role="seller_agent",
                    actor_name="Seller AI Agent",
                    details=clearance_msg,
                ))
                timeline.append({
                    "round": last_r,
                    "actor": "Seller AI Agent",
                    "role": "seller_agent",
                    "action": "Accepted",
                    "price": current_buyer_offer,
                    "message": clearance_msg,
                })
                db.commit()
                order = cls.accept_bid(
                    db,
                    bid_id=bid.id,
                    actor_role="ai_agent",
                    actor_name="Autonomous Negotiation Engine",
                    agreed_price=current_buyer_offer,
                    agreed_quantity=actual_quantity,
                )
                return {
                    "deal_reached": True,
                    "agreed_price": current_buyer_offer,
                    "agreed_quantity": actual_quantity,
                    "rounds": last_r,
                    "bid": bid,
                    "order": order,
                    "timeline": timeline,
                }
            else:
                cls.reject_bid(
                    db,
                    bid_id=bid.id,
                    reason=f"Agents could not converge. Buyer ceiling ₹{buyer_max_budget:.2f}/kg vs Seller floor ₹{floor_price:.2f}/kg.",
                    actor_role="ai_agent",
                    actor_name="Autonomous Negotiation Engine",
                )
                return {
                    "deal_reached": False,
                    "agreed_price": None,
                    "agreed_quantity": actual_quantity,
                    "rounds": last_r,
                    "bid": bid,
                    "order": None,
                    "timeline": timeline,
                }



# ---------------------------------------------------------------------------
# 4. Agent 4: Logistics Planning Agent (LogisticsAgent)
# ---------------------------------------------------------------------------
class LogisticsAgent:
    """Assigns vehicles, calculates ETAs, validates capacity & freshness."""

    @staticmethod
    def assign_vehicle(db: Session, batch: InventoryBatch, demand: DemandRequest, quantity: float) -> Optional[Vehicle]:
        now = datetime.now(timezone.utc)
        suppliers = {s.id: s for s in db.exec(select(Supplier)).all()}
        buyers = {b.id: b for b in db.exec(select(Buyer)).all()}

        sup = suppliers.get(batch.supplier_id)
        buy = buyers.get(demand.buyer_id)
        dist = 80.0
        if sup and buy and sup.lat and buy.lat:
            dist = _haversine(sup.lat, sup.lng, buy.lat, buy.lng)

        eta_td = estimate_eta(dist)
        estimated_arrival = now + eta_td

        if estimated_arrival > batch.usable_until or estimated_arrival > demand.delivery_deadline:
            return None

        vehicles = db.exec(
            select(Vehicle).where(
                Vehicle.status == "available",
                Vehicle.availability_end >= demand.delivery_deadline,
            )
        ).all()

        best: Optional[Vehicle] = None
        for v in vehicles:
            if (v.assigned_load_kg + quantity) > v.capacity_kg:
                continue
            if best is None or v.cost_per_km < best.cost_per_km:
                best = v

        if best:
            prev = best.status
            best.assigned_load_kg += quantity
            if best.assigned_load_kg >= best.capacity_kg:
                best.status = "assigned"
            db.add(best)
            db.commit()
            db.refresh(best)
            _log(db, "vehicle_assigned", "logistics",
                 f"Vehicle #{best.id} ({best.vehicle_type}) assigned {quantity}kg, ETA {estimated_arrival.strftime('%H:%M')}",
                 entity_id=best.id, entity_type="vehicle", prev=prev,
                 nxt="assigned" if best.status == "assigned" else "available")

        return best

    @staticmethod
    def release_vehicle(db: Session, vehicle_id: int, quantity: float, reason: str = ""):
        vehicle = db.get(Vehicle, vehicle_id)
        if not vehicle:
            return
        prev = vehicle.status
        vehicle.assigned_load_kg = max(0.0, vehicle.assigned_load_kg - quantity)
        vehicle.status = "available"
        db.add(vehicle)
        db.commit()
        _log(db, "vehicle_released", "logistics",
             f"Vehicle #{vehicle_id} released {quantity}kg load",
             entity_id=vehicle_id, entity_type="vehicle", prev=prev, nxt="available", reason=reason)


# ---------------------------------------------------------------------------
# 5. Agent 5: Recovery and Replanning Agent (RecoveryAgent)
# ---------------------------------------------------------------------------
class RecoveryAgent:
    """Handles disruptions: vehicle unavailability, buyer cancellations, new demand."""

    @staticmethod
    def handle_vehicle_unavailable(db: Session, vehicle_id: int) -> List[Order]:
        vehicle = db.get(Vehicle, vehicle_id)
        if not vehicle:
            return []

        prev = vehicle.status
        vehicle.status = "unavailable"
        vehicle.assigned_load_kg = 0.0
        db.add(vehicle)
        db.commit()
        _log(db, "vehicle_unavailable", "recovery",
             f"Vehicle #{vehicle_id} marked unavailable. Starting replanning…",
             entity_id=vehicle_id, entity_type="vehicle", prev=prev, nxt="unavailable")

        affected_orders = db.exec(
            select(Order).where(
                Order.vehicle_id == vehicle_id,
                Order.status.in_(["confirmed", "pickup_scheduled"]),
            )
        ).all()

        replanned = []
        for order in affected_orders:
            batch = db.get(InventoryBatch, order.batch_id)
            demands = db.exec(
                select(DemandRequest).where(
                    DemandRequest.produce_type == batch.produce_type,
                    DemandRequest.status.in_(["open", "partially_fulfilled"]),
                )
            ).all()
            best_demand = demands[0] if demands else None

            new_vehicle = None
            if best_demand:
                new_vehicle = LogisticsAgent.assign_vehicle(db, batch, best_demand, order.quantity)

            if new_vehicle:
                prev_v = order.vehicle_id
                order.vehicle_id = new_vehicle.id
                db.add(order)
                db.commit()
                _log(db, "order_replanned", "recovery",
                     f"Order #{order.id}: vehicle replaced #{prev_v}→#{new_vehicle.id}",
                     entity_id=order.id, entity_type="order",
                     prev=f"vehicle_{prev_v}", nxt=f"vehicle_{new_vehicle.id}",
                     reason="Original vehicle unavailable")
                replanned.append(order)
            else:
                order.status = "needs_review"
                db.add(order)
                db.commit()
                _log(db, "escalation_required", "recovery",
                     f"Order #{order.id}: no replacement vehicle found. Human review needed.",
                     entity_id=order.id, entity_type="order",
                     prev="confirmed", nxt="needs_review",
                     reason="No feasible replacement vehicle")

        return replanned

    @staticmethod
    def handle_buyer_cancellation(db: Session, order_id: int) -> Dict[str, Any]:
        order = db.get(Order, order_id)
        if not order:
            return {"success": False, "reason": "Order not found"}
        if order.status in ("delivered", "cancelled"):
            return {"success": False, "reason": f"Order already {order.status}"}

        batch = db.get(InventoryBatch, order.batch_id)
        if batch and order.status not in ("delivered",):
            batch.quantity_reserved = max(0.0, batch.quantity_reserved - order.quantity)
            batch.quantity_available += order.quantity
            db.add(batch)

        if order.vehicle_id:
            LogisticsAgent.release_vehicle(
                db, order.vehicle_id, order.quantity,
                reason=f"Buyer cancellation of order #{order_id}"
            )

        prev = order.status
        order.status = "cancelled"
        order.rejection_reason = "Cancelled by buyer"
        db.add(order)
        db.commit()

        _log(db, "order_cancelled", "recovery",
             f"Order #{order_id} cancelled. {order.quantity}kg returned to available inventory.",
             entity_id=order_id, entity_type="order", prev=prev, nxt="cancelled",
             reason="Buyer cancellation")

        new_proposals = MatchingAgent.run(db, persist=True)

        return {
            "success": True,
            "released_qty": order.quantity,
            "new_proposals": len(new_proposals),
        }


# ---------------------------------------------------------------------------
# 6. Agent 6: Coordinator Agent
# ---------------------------------------------------------------------------
class CoordinatorAgent:
    """
    Top-level orchestrator that:
    1. Runs inventory expiration and risk monitoring cycles
    2. Coordinates buyer matching runs
    3. Handles order confirmation and inventory reservation settlement
    """

    @staticmethod
    def run_cycle(db: Session) -> Dict[str, Any]:
        expired_count = InventoryAgent.mark_expired(db)
        at_risk = InventoryAgent.get_at_risk(db)

        existing_pending = db.exec(
            select(MatchProposal).where(MatchProposal.status == "pending")
        ).all()
        if not existing_pending:
            proposals = MatchingAgent.run(db, persist=True)
        else:
            proposals = existing_pending

        if expired_count or at_risk or proposals:
            _log(db, "cycle_complete", "coordinator",
                 f"Cycle: {expired_count} expired, {len(at_risk)} at-risk, {len(proposals)} proposals",
                 nxt="ready")

        return {
            "expired_batches": expired_count,
            "at_risk": [
                {
                    "batch_id": r["batch"].id,
                    "produce_type": r["batch"].produce_type,
                    "quantity_available": r["batch"].quantity_available,
                    "risk_level": r["risk_level"],
                    "hours_remaining": round(r["hours_remaining"], 1),
                    "value_at_risk": r["value_at_risk"],
                }
                for r in at_risk
            ],
            "match_proposals": len(proposals),
        }

    @staticmethod
    def confirm_order_from_proposal(db: Session, proposal_id: int) -> Order:
        proposal = db.get(MatchProposal, proposal_id)
        if not proposal or proposal.status != "pending":
            raise ValueError("Proposal not found or already actioned")

        batch = db.get(InventoryBatch, proposal.batch_id)
        demand = db.get(DemandRequest, proposal.demand_id)

        if not batch or not demand:
            raise ValueError("Linked batch or demand not found")

        if batch.status != "available":
            raise ValueError(f"Batch #{batch.id} is no longer available (status: {batch.status})")
        if batch.asking_price > demand.maximum_price:
            raise ValueError("Price no longer acceptable to buyer")

        qty = min(proposal.proposed_quantity, batch.quantity_available,
                  demand.quantity_required - demand.quantity_fulfilled)
        if qty < batch.min_sale_quantity:
            raise ValueError("Remaining quantity below minimum sale threshold")

        vehicle = LogisticsAgent.assign_vehicle(db, batch, demand, qty)
        if not vehicle:
            raise ValueError("No feasible vehicle available for delivery")

        batch.quantity_reserved = batch.quantity_reserved + qty
        batch.quantity_available = batch.quantity_available - qty
        if batch.quantity_available <= 0:
            batch.status = "reserved"
        db.add(batch)

        demand.quantity_fulfilled += qty
        if demand.quantity_fulfilled >= demand.quantity_required:
            demand.status = "fulfilled"
        else:
            demand.status = "partially_fulfilled"
        db.add(demand)

        suppliers = {s.id: s for s in db.exec(select(Supplier)).all()}
        buyers = {b.id: b for b in db.exec(select(Buyer)).all()}
        sup = suppliers.get(batch.supplier_id)
        buy = buyers.get(demand.buyer_id)
        dist = 80.0
        if sup and buy and sup.lat and buy.lat:
            dist = _haversine(sup.lat, sup.lng, buy.lat, buy.lng)
        eta = datetime.now(timezone.utc) + estimate_eta(dist)

        gross = round(qty * proposal.proposed_price, 2)
        fee = round(gross * PLATFORM_FEE_RATE, 2)
        t_cost = proposal.estimated_transport_cost
        proceeds = round(gross - fee - t_cost, 2)

        order = Order(
            proposal_id=proposal.id,
            buyer_id=demand.buyer_id,
            supplier_id=batch.supplier_id,
            batch_id=batch.id,
            vehicle_id=vehicle.id,
            quantity=qty,
            agreed_price=proposal.proposed_price,
            gross_value=gross,
            transport_cost=t_cost,
            platform_fee=fee,
            supplier_proceeds=proceeds,
            status="confirmed",
            confirmed_at=datetime.now(timezone.utc),
            estimated_arrival=eta,
            invoice_number=f"INV-{datetime.now().strftime('%Y%m')}-P{proposal.id:04d}",
        )
        db.add(order)

        proposal.status = "accepted"
        db.add(proposal)

        db.commit()
        db.refresh(order)

        _log(db, "order_created", "coordinator",
             f"Order #{order.id}: {qty}kg {batch.produce_type} → buyer #{demand.buyer_id} confirmed. ETA {eta.strftime('%d %b %H:%M')}",
             entity_id=order.id, entity_type="order", prev="proposed", nxt="confirmed")

        return order
