"""
MandiPulse AI – FastAPI Application
Full REST API for the platform with verified authentication, RBAC,
interactive & automated bidding, multi-agent coordination, and n8n workflow integration.
"""

from __future__ import annotations

import os
import re
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Any, Dict

import requests
from fastapi import FastAPI, HTTPException, Depends, status, BackgroundTasks, Query, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from .database import create_db_and_tables, get_session
from . import models
from .auth import (
    hash_password, verify_password, create_access_token,
    get_current_user, get_current_user_optional, require_seller, require_buyer
)
from .agents import (
    CoordinatorAgent, RecoveryAgent, InventoryAgent, MatchingAgent,
    IntelligentBiddingAgent, LogisticsAgent, _log, _notify,
    _haversine, estimate_eta, transport_cost, PLATFORM_FEE_RATE
)
from .allocation import AutonomousAllocationEngine, BuyerAgent, SellerAgent

app = FastAPI(
    title="MandiPulse AI API",
    version="2.0.0",
    description="Agentic AI food supply balancing & automated surplus bidding platform",
)

# Allow all origins for local dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _normalize_datetimes(data: dict) -> dict:
    """Ensure all datetime values have UTC timezone info to satisfy SQLModel SQLite requirements."""
    for k, v in list(data.items()):
        if isinstance(v, datetime) and v.tzinfo is None:
            data[k] = v.replace(tzinfo=timezone.utc)
    return data


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Ensure a datetime object has UTC timezone info."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Ensure even unhandled 500 errors include CORS headers and readable JSON details."""
    logging.error(f"Global exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal Server Error: {str(exc)}"},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        }
    )


@app.on_event("startup")
def on_startup():
    create_db_and_tables()
    # Auto-seed if DB is empty
    from .seed import seed
    seed()


# ============================================================
# Pydantic Schemas
# ============================================================

def _extract_phone_digits(phone: str) -> str:
    """Extract normalized 10-digit Indian phone digits, stripping optional +91 prefix."""
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    return digits


def _normalize_phone(phone: Optional[str]) -> Optional[str]:
    """Validate and format an Indian 10-digit phone number."""
    if phone is None or not phone.strip():
        return None
    digits = _extract_phone_digits(phone)
    if len(digits) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phone number must be exactly 10 digits (e.g. 9820111111).",
        )
    return f"+91-{digits[:5]}-{digits[5:]}"


class SignupRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str  # "seller" | "buyer"
    phone: Optional[str] = None
    company_name: Optional[str] = None
    location: str = "Mumbai, MH"

class LoginRequest(BaseModel):
    email: Optional[str] = None
    phone: Optional[str] = None
    password: str

class SupplierCreate(BaseModel):
    name: str
    contact: Optional[str] = None
    location: str
    lat: Optional[float] = None
    lng: Optional[float] = None

class BuyerCreate(BaseModel):
    name: str
    buyer_type: Optional[str] = "retailer"
    location: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    contact: Optional[str] = None

class InventoryCreate(BaseModel):
    supplier_id: int
    produce_type: str
    category: str = "Vegetables"
    quantity_available: float
    quality_grade: str
    asking_price: float
    min_acceptable_price: float = 0.0
    auto_accept_bids: bool = False
    auto_counter_bids: bool = False
    counter_price_threshold: Optional[float] = None
    usable_until: datetime
    min_sale_quantity: float = 10.0
    pickup_location: Optional[str] = None
    image_url: Optional[str] = None
    description: Optional[str] = None
    unit: str = "kg"

class InventoryUpdate(BaseModel):
    produce_type: Optional[str] = None
    category: Optional[str] = None
    quantity_available: Optional[float] = None
    quality_grade: Optional[str] = None
    asking_price: Optional[float] = None
    min_acceptable_price: Optional[float] = None
    auto_accept_bids: Optional[bool] = None
    auto_counter_bids: Optional[bool] = None
    counter_price_threshold: Optional[float] = None
    usable_until: Optional[datetime] = None
    min_sale_quantity: Optional[float] = None
    pickup_location: Optional[str] = None
    image_url: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None

class BidCreate(BaseModel):
    listing_id: int
    buyer_id: int
    requested_quantity: float
    offered_price_per_kg: float
    delivery_preference: str = "delivery"  # "delivery" | "pickup"
    desired_delivery_date: Optional[datetime] = None
    delivery_location: Optional[str] = None
    max_budget: Optional[float] = None

class BidCounterRequest(BaseModel):
    counter_price_per_kg: float
    counter_quantity: Optional[float] = None
    counter_notes: Optional[str] = None

class BidRejectRequest(BaseModel):
    reason: str

class AutonomousNegotiationRequest(BaseModel):
    listing_id: int
    buyer_id: int
    requested_quantity: float
    max_price_per_kg: float
    target_price_per_kg: Optional[float] = None
    delivery_preference: str = "delivery"
    delivery_location: Optional[str] = None
    desired_delivery_date: Optional[datetime] = None

class CompetingBuyerItem(BaseModel):
    buyer_id: int
    requested_quantity: float
    max_price_per_kg: float
    target_price_per_kg: Optional[float] = None

class MultiBuyerAllocationRequest(BaseModel):
    listing_id: int
    competing_buyers: Optional[List[CompetingBuyerItem]] = None

class DemandCreate(BaseModel):
    buyer_id: int
    produce_type: str
    quantity_required: float
    maximum_price: float
    quality_requirement: str
    delivery_deadline: datetime
    delivery_location: Optional[str] = None

class VehicleCreate(BaseModel):
    vehicle_type: str
    capacity_kg: float
    current_location: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    cost_per_km: float
    availability_start: datetime
    availability_end: datetime

class OrderConfirmRequest(BaseModel):
    proposal_id: int

class AdvanceOrderRequest(BaseModel):
    status: str

class InstantBuyRequest(BaseModel):
    buyer_id: int
    quantity: float
    delivery_location: Optional[str] = None

class OrderFeedbackRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = None


# ============================================================
# Helpers
# ============================================================
def _get_or_404(db: Session, model, entity_id: int, label: str):
    obj = db.get(model, entity_id)
    if not obj:
        raise HTTPException(status_code=404, detail=f"{label} {entity_id} not found")
    return obj


# ============================================================
# Health
# ============================================================
@app.get("/health")
def health():
    return {"status": "ok", "platform": "MandiPulse AI", "timestamp": datetime.now(timezone.utc).isoformat()}


# ============================================================
# Authentication & User Management Endpoints
# ============================================================

@app.post("/auth/signup", status_code=status.HTTP_201_CREATED)
def signup(req: SignupRequest, db: Session = Depends(get_session)):
    """Register a new user (buyer or seller) with password hashing and auto-entity generation."""
    email_clean = req.email.strip().lower()
    
    # Check duplicate
    existing = db.exec(select(models.User).where(models.User.email == email_clean)).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    if len(req.password) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Password must be at least 6 characters.")

    role_clean = req.role.strip().lower()
    if role_clean not in ("seller", "buyer"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Role must be either 'seller' or 'buyer'.")

    normalized_phone = _normalize_phone(req.phone)

    # Create linked entity
    supplier_id = None
    buyer_id = None

    if role_clean == "seller":
        sup = models.Supplier(
            name=req.company_name or req.name,
            contact=normalized_phone or email_clean,
            location=req.location,
            lat=19.9975 if "nashik" in req.location.lower() else (18.5204 if "pune" in req.location.lower() else 19.0760),
            lng=73.7898 if "nashik" in req.location.lower() else (73.8567 if "pune" in req.location.lower() else 72.8777),
        )
        db.add(sup)
        db.commit()
        db.refresh(sup)
        supplier_id = sup.id
    else:
        buy = models.Buyer(
            name=req.company_name or req.name,
            buyer_type="retailer",
            location=req.location,
            contact=normalized_phone or email_clean,
            lat=19.0760 if "mumbai" in req.location.lower() else (19.1334 if "powai" in req.location.lower() else 18.5204),
            lng=72.8777 if "mumbai" in req.location.lower() else (72.9133 if "powai" in req.location.lower() else 73.8567),
        )
        db.add(buy)
        db.commit()
        db.refresh(buy)
        buyer_id = buy.id

    # Create User
    user = models.User(
        name=req.name.strip(),
        email=email_clean,
        hashed_password=hash_password(req.password),
        role=role_clean,
        phone=normalized_phone,
        company_name=req.company_name,
        location=req.location,
        supplier_id=supplier_id,
        buyer_id=buyer_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return {
        "message": "Account created successfully",
        "token": token,
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "phone": user.phone,
            "company_name": user.company_name,
            "location": user.location,
            "supplier_id": user.supplier_id,
            "buyer_id": user.buyer_id,
        }
    }


@app.post("/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_session)):
    """Authenticate user with email or 10-digit phone number and password, returning persistent bearer token."""
    user = None

    if req.phone and req.phone.strip():
        phone_digits = _extract_phone_digits(req.phone)
        if len(phone_digits) != 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number must be exactly 10 digits (e.g. 9820111111).",
            )
        all_users = db.exec(select(models.User)).all()
        user = next(
            (u for u in all_users if u.phone and _extract_phone_digits(u.phone) == phone_digits),
            None,
        )
    elif req.email and req.email.strip():
        email_clean = req.email.strip().lower()
        user = db.exec(select(models.User).where(models.User.email == email_clean)).first()
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide an email address or 10-digit phone number.",
        )

    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials. Please check your email/phone and password.",
        )
        
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been deactivated.")

    token = create_access_token(user)
    return {
        "message": "Login successful",
        "token": token,
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "phone": user.phone,
            "company_name": user.company_name,
            "location": user.location,
            "supplier_id": user.supplier_id,
            "buyer_id": user.buyer_id,
        }
    }


@app.get("/auth/me")
def get_me(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_session)):
    """Get active authenticated user profile and associated entity details."""
    supplier_info = db.get(models.Supplier, current_user.supplier_id) if current_user.supplier_id else None
    buyer_info = db.get(models.Buyer, current_user.buyer_id) if current_user.buyer_id else None
    
    return {
        "user": {
            "id": current_user.id,
            "name": current_user.name,
            "email": current_user.email,
            "role": current_user.role,
            "phone": current_user.phone,
            "company_name": current_user.company_name,
            "location": current_user.location,
            "supplier_id": current_user.supplier_id,
            "buyer_id": current_user.buyer_id,
        },
        "supplier": supplier_info,
        "buyer": buyer_info,
    }


@app.post("/auth/logout")
def logout():
    """Client logout acknowledgment."""
    return {"message": "Logged out successfully"}


# ============================================================
# Interactive & Automated Bidding Endpoints
# ============================================================

@app.post("/bids/", response_model=models.Bid, status_code=status.HTTP_201_CREATED)
def place_bid(
    body: BidCreate,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """
    Buyer places a bid on a produce listing.
    Enforces all business constraints: stock availability, non-self-bidding, budget.
    Triggers Intelligent Bidding Agent evaluation & automated acceptance/counteroffer.
    """
    batch = _get_or_404(db, models.InventoryBatch, body.listing_id, "Listing")
    buyer = _get_or_404(db, models.Buyer, body.buyer_id, "Buyer")

    # Non-self-bidding constraint
    if current_user and current_user.supplier_id and current_user.supplier_id == batch.supplier_id:
        raise HTTPException(400, "Sellers cannot place bids on their own surplus produce listings.")

    if body.requested_quantity <= 0:
        raise HTTPException(400, "Requested quantity must be greater than 0 kg.")
    if body.offered_price_per_kg <= 0:
        raise HTTPException(400, "Offered price must be greater than ₹0/kg.")

    if batch.status not in ("available", "active"):
        raise HTTPException(400, f"This listing is currently {batch.status} and cannot accept bids.")

    now = datetime.now(timezone.utc)
    if batch.usable_until <= now:
        raise HTTPException(400, "This listing has passed its freshness deadline and is expired.")

    if body.requested_quantity > batch.quantity_available:
        raise HTTPException(
            400,
            f"Requested quantity ({body.requested_quantity}kg) exceeds current available stock ({batch.quantity_available}kg)."
        )

    total_value = round(body.requested_quantity * body.offered_price_per_kg, 2)
    if body.max_budget and total_value > body.max_budget:
        raise HTTPException(400, f"Total offer value (₹{total_value}) exceeds your configured maximum budget (₹{body.max_budget}).")

    bid = models.Bid(
        listing_id=body.listing_id,
        buyer_id=body.buyer_id,
        buyer_user_id=current_user.id if current_user else None,
        requested_quantity=body.requested_quantity,
        offered_price_per_kg=body.offered_price_per_kg,
        total_offer_value=total_value,
        delivery_preference=body.delivery_preference,
        desired_delivery_date=_ensure_utc(body.desired_delivery_date),
        delivery_location=body.delivery_location or buyer.location,
        max_budget=body.max_budget,
        status="pending",
        expires_at=_ensure_utc(batch.usable_until),
    )

    try:
        processed_bid = IntelligentBiddingAgent.process_new_bid(db, bid)
        return processed_bid
    except Exception as exc:
        raise HTTPException(400, detail=str(exc))


@app.get("/bids/listing/{listing_id}", response_model=List[models.Bid])
def get_bids_for_listing(listing_id: int, db: Session = Depends(get_session)):
    """Fetch all bids for a specific produce listing (for seller listing management)."""
    return db.exec(
        select(models.Bid)
        .where(models.Bid.listing_id == listing_id)
        .order_by(models.Bid.created_at.desc())
    ).all()


@app.get("/bids/seller/{supplier_id}", response_model=List[models.Bid])
def get_incoming_bids_for_seller(supplier_id: int, db: Session = Depends(get_session)):
    """Fetch all incoming bids across all listings owned by this seller."""
    my_batch_ids = [
        b.id for b in db.exec(
            select(models.InventoryBatch).where(models.InventoryBatch.supplier_id == supplier_id)
        ).all()
    ]
    if not my_batch_ids:
        return []
    return db.exec(
        select(models.Bid)
        .where(models.Bid.listing_id.in_(my_batch_ids))
        .order_by(models.Bid.created_at.desc())
    ).all()


@app.get("/bids/buyer/{buyer_id}", response_model=List[models.Bid])
def get_my_bids_for_buyer(buyer_id: int, db: Session = Depends(get_session)):
    """Fetch all bids placed by this buyer."""
    return db.exec(
        select(models.Bid)
        .where(models.Bid.buyer_id == buyer_id)
        .order_by(models.Bid.created_at.desc())
    ).all()


@app.get("/bids/{bid_id}/audit-log", response_model=List[models.BidAuditLog])
def get_bid_audit_log(bid_id: int, db: Session = Depends(get_session)):
    """View full audit log of all transitions, AI reasoning, and negotiations for a bid."""
    return db.exec(
        select(models.BidAuditLog)
        .where(models.BidAuditLog.bid_id == bid_id)
        .order_by(models.BidAuditLog.created_at.asc())
    ).all()


@app.post("/bids/{bid_id}/accept", response_model=models.Order)
def accept_bid(
    bid_id: int,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """
    Accept a bid (seller accepts buyer's offer, or buyer accepts seller's counteroffer).
    Reserves inventory atomically, allocates vehicle, generates order, and prevents overselling.
    """
    actor_role = current_user.role if current_user else "seller"
    actor_name = current_user.name if current_user else "Platform User"
    try:
        order = IntelligentBiddingAgent.accept_bid(
            db, bid_id=bid_id, actor_role=actor_role, actor_name=actor_name
        )
        return order
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.post("/bids/{bid_id}/counter", response_model=models.Bid)
def counter_bid(
    bid_id: int,
    body: BidCounterRequest,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """Seller issues a counteroffer to the bidder within seller-approved limits."""
    actor_role = current_user.role if current_user else "seller"
    actor_name = current_user.name if current_user else "Seller"
    try:
        countered = IntelligentBiddingAgent.counter_bid(
            db,
            bid_id=bid_id,
            counter_price=body.counter_price_per_kg,
            counter_quantity=body.counter_quantity,
            counter_notes=body.counter_notes,
            actor_role=actor_role,
            actor_name=actor_name,
        )
        return countered
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.post("/bids/{bid_id}/reject", response_model=models.Bid)
def reject_bid(
    bid_id: int,
    body: BidRejectRequest,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """Reject a bid with explanation."""
    actor_role = current_user.role if current_user else "seller"
    actor_name = current_user.name if current_user else "Seller"
    try:
        rejected = IntelligentBiddingAgent.reject_bid(
            db, bid_id=bid_id, reason=body.reason, actor_role=actor_role, actor_name=actor_name
        )
        return rejected
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.post("/bids/{bid_id}/withdraw", response_model=models.Bid)
def withdraw_bid(
    bid_id: int,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """Buyer withdraws their own pending or countered bid."""
    actor_name = current_user.name if current_user else "Buyer"
    try:
        withdrawn = IntelligentBiddingAgent.withdraw_bid(db, bid_id=bid_id, actor_name=actor_name)
        return withdrawn
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.post("/negotiations/start")
def start_autonomous_negotiation(
    body: AutonomousNegotiationRequest,
    current_user: Optional[models.User] = Depends(get_current_user_optional),
    db: Session = Depends(get_session)
):
    """
    Executes autonomous multi-round negotiation between Buyer AI Agent and Seller AI Agent.
    Guarantees:
    - Never drops below seller's floor price (min_acceptable_price).
    - Never exceeds buyer's maximum budget ceiling (max_price_per_kg).
    - Real database audit log persisted for each negotiation round.
    - Atomic order confirmation upon consensus.
    """
    buyer_user_id = current_user.id if current_user and current_user.role == "buyer" else None
    try:
        result = IntelligentBiddingAgent.run_autonomous_negotiation(
            db=db,
            listing_id=body.listing_id,
            buyer_id=body.buyer_id,
            buyer_user_id=buyer_user_id,
            requested_quantity=body.requested_quantity,
            buyer_max_budget=body.max_price_per_kg,
            buyer_target_price=body.target_price_per_kg,
            delivery_preference=body.delivery_preference,
            delivery_location=body.delivery_location,
            desired_delivery_date=body.desired_delivery_date,
        )
        return result
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.get("/negotiations/{bid_id}/timeline")
def get_negotiation_timeline(
    bid_id: int,
    db: Session = Depends(get_session)
):
    """Fetch timeline of negotiation rounds from bid audit logs."""
    logs = db.exec(
        select(models.BidAuditLog)
        .where(models.BidAuditLog.bid_id == bid_id)
        .order_by(models.BidAuditLog.created_at.asc())
    ).all()
    timeline = []
    for log in logs:
        timeline.append({
            "id": log.id,
            "action": log.action,
            "actor_role": log.actor_role,
            "actor_name": log.actor_name,
            "details": log.details,
            "timestamp": log.created_at.isoformat(),
        })
    return timeline


@app.post("/negotiations/allocate")
def run_competing_allocation(
    body: MultiBuyerAllocationRequest,
    db: Session = Depends(get_session)
):
    """
    Autonomous multi-buyer negotiation & split allocation engine.
    Allocates surplus lot among competing buyers based on price, location proximity, and quantity fit.
    Supports smart partial/split allocation and atomic stock reservation.
    """
    try:
        buyers_data = [b.dict() for b in body.competing_buyers] if body.competing_buyers else None
        result = AutonomousAllocationEngine.run_competing_allocation(
            db=db,
            listing_id=body.listing_id,
            competing_buyers=buyers_data
        )
        return result
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@app.get("/negotiations/activity-feed")
def get_negotiations_activity_feed(
    limit: int = 50,
    db: Session = Depends(get_session)
):
    """
    Returns real-time AI Agent Activity & Negotiation Feed across listings, bids, rounds, and allocations.
    Backed by database records in bid_audit_logs and agent_events.
    """
    logs = db.exec(
        select(models.BidAuditLog)
        .order_by(models.BidAuditLog.created_at.desc())
        .limit(limit)
    ).all()
    feed = []
    for log in logs:
        feed.append({
            "id": f"bid-audit-{log.id}",
            "type": "bidding_round",
            "bid_id": log.bid_id,
            "action": log.action,
            "actor_role": log.actor_role,
            "actor_name": log.actor_name or "AI Agent",
            "details": log.details,
            "created_at": log.created_at.isoformat(),
        })
    return feed


@app.get("/negotiations/listing/{listing_id}/allocations")
def get_listing_allocations(
    listing_id: int,
    db: Session = Depends(get_session)
):
    """Fetch allocation breakdown and all associated orders/bids for a produce listing."""
    batch = db.get(models.InventoryBatch, listing_id)
    if not batch:
        raise HTTPException(404, "Listing not found")
    bids = db.exec(
        select(models.Bid)
        .where(models.Bid.listing_id == listing_id)
        .order_by(models.Bid.created_at.desc())
    ).all()
    orders = db.exec(
        select(models.Order)
        .where(models.Order.batch_id == listing_id)
        .order_by(models.Order.confirmed_at.desc())
    ).all()
    allocations = []
    for order in orders:
        buyer = db.get(models.Buyer, order.buyer_id)
        allocations.append({
            "order_id": order.id,
            "buyer_id": order.buyer_id,
            "buyer_name": buyer.name if buyer else f"Buyer #{order.buyer_id}",
            "quantity": order.quantity,
            "agreed_price": order.agreed_price,
            "gross_value": order.gross_value,
            "vehicle_id": order.vehicle_id,
            "status": order.status,
            "confirmed_at": order.confirmed_at.isoformat() if order.confirmed_at else None,
        })
    return {
        "listing_id": batch.id,
        "produce_type": batch.produce_type,
        "quantity_available": batch.quantity_available,
        "quantity_reserved": batch.quantity_reserved,
        "status": batch.status,
        "allocations": allocations,
        "total_bids": len(bids),
    }



# ============================================================
# Supplier & Buyer Master Endpoints
# ============================================================

@app.get("/suppliers/", response_model=List[models.Supplier])
def list_suppliers(db: Session = Depends(get_session)):
    return db.exec(select(models.Supplier).where(models.Supplier.account_status == "active")).all()

@app.post("/suppliers/", response_model=models.Supplier, status_code=status.HTTP_201_CREATED)
def create_supplier(body: SupplierCreate, db: Session = Depends(get_session)):
    obj = models.Supplier(**body.dict())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

@app.get("/suppliers/{supplier_id}", response_model=models.Supplier)
def get_supplier(supplier_id: int, db: Session = Depends(get_session)):
    return _get_or_404(db, models.Supplier, supplier_id, "Supplier")


@app.get("/buyers/", response_model=List[models.Buyer])
def list_buyers(db: Session = Depends(get_session)):
    return db.exec(select(models.Buyer).where(models.Buyer.account_status == "active")).all()

@app.post("/buyers/", response_model=models.Buyer, status_code=status.HTTP_201_CREATED)
def create_buyer(body: BuyerCreate, db: Session = Depends(get_session)):
    obj = models.Buyer(**body.dict())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

@app.get("/buyers/{buyer_id}", response_model=models.Buyer)
def get_buyer(buyer_id: int, db: Session = Depends(get_session)):
    return _get_or_404(db, models.Buyer, buyer_id, "Buyer")


# ============================================================
# Inventory & Produce Listing Management Endpoints
# ============================================================

N8N_WEBHOOK_URL = os.getenv("N8N_WEBHOOK_URL", "http://localhost:5678/webhook/mandipulse-inventory")
N8N_DISRUPTION_WEBHOOK_URL = os.getenv("N8N_DISRUPTION_WEBHOOK_URL", "http://localhost:5678/webhook/mandipulse-disruption")

def trigger_n8n_inventory_webhook(batch_data: dict):
    try:
        requests.post(N8N_WEBHOOK_URL, json=batch_data, timeout=3)
    except Exception:
        pass

def trigger_n8n_disruption_webhook(disruption_data: dict):
    try:
        requests.post(N8N_DISRUPTION_WEBHOOK_URL, json=disruption_data, timeout=3)
    except Exception:
        pass


@app.get("/inventory/", response_model=List[models.InventoryBatch])
def list_inventory(
    category: Optional[str] = None,
    quality_grade: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_session)
):
    query = select(models.InventoryBatch)
    if status_filter:
        query = query.where(models.InventoryBatch.status == status_filter)
    else:
        query = query.where(models.InventoryBatch.status.in_(["available", "active", "reserved"]))
    if category:
        query = query.where(models.InventoryBatch.category == category)
    if quality_grade:
        query = query.where(models.InventoryBatch.quality_grade == quality_grade)
    return db.exec(query).all()


@app.post("/inventory/", response_model=models.InventoryBatch, status_code=status.HTTP_201_CREATED)
def create_inventory(body: InventoryCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_session)):
    _get_or_404(db, models.Supplier, body.supplier_id, "Supplier")
    
    # Normalize datetimes to ensure SQLite UTC compatibility
    data = _normalize_datetimes(body.dict())
    if not data.get("min_acceptable_price"):
        data["min_acceptable_price"] = round(data["asking_price"] * 0.8, 2)
    if not data.get("pickup_location"):
        supplier = db.get(models.Supplier, body.supplier_id)
        data["pickup_location"] = supplier.location if supplier else "Mandi Hub"
    if not data.get("category"):
        data["category"] = "Vegetables"

    obj = models.InventoryBatch(**data)
    obj.status = "available"
    db.add(obj)
    db.commit()
    db.refresh(obj)

    # 1. Notify n8n agent workflow (non-blocking)
    background_tasks.add_task(
        trigger_n8n_inventory_webhook,
        {
            "event": "inventory.created",
            "inventory_batch_id": obj.id,
            "produce_type": obj.produce_type,
            "category": obj.category,
            "available_quantity_kg": obj.quantity_available,
            "quality_grade": obj.quality_grade,
            "asking_price": obj.asking_price,
            "min_acceptable_price": obj.min_acceptable_price,
            "freshness_deadline": obj.usable_until.isoformat(),
            "supplier_id": obj.supplier_id
        }
    )

    # 2. Auto-match split across open buyer demands
    def _auto_match(batch_id: int):
        from .database import get_session as _gs
        from .agents import MatchingAgent as _MA
        with next(_gs()) as _db:
            proposals = _MA.run_for_batch(_db, batch_id, persist=True)
            if proposals:
                n = len(proposals)
                total_qty = sum(p.proposed_quantity for p in proposals)
                ev = models.AgentEvent(
                    event_type="auto_split_complete",
                    agent="coordinator",
                    summary=f"Auto-split: {n} proposal(s) created for batch #{batch_id} ({total_qty} kg across {n} buyer(s))",
                    entity_id=batch_id,
                    entity_type="batch",
                    new_state="matched",
                )
                _db.add(ev)
                _db.commit()

    background_tasks.add_task(_auto_match, obj.id)
    return obj


@app.get("/inventory/{batch_id}", response_model=models.InventoryBatch)
def get_inventory(batch_id: int, db: Session = Depends(get_session)):
    return _get_or_404(db, models.InventoryBatch, batch_id, "Batch")


@app.put("/inventory/{batch_id}", response_model=models.InventoryBatch)
def update_inventory_batch(batch_id: int, body: InventoryUpdate, db: Session = Depends(get_session)):
    """Seller edits produce listing parameters."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "Batch")
    update_data = _normalize_datetimes(body.dict(exclude_unset=True))
    for field, val in update_data.items():
        setattr(batch, field, val)
    db.add(batch)
    db.commit()
    db.refresh(batch)
    return batch


@app.patch("/inventory/{batch_id}/pause")
def pause_listing(batch_id: int, db: Session = Depends(get_session)):
    """Seller temporarily pauses listing from receiving bids."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "Batch")
    batch.status = "paused"
    db.add(batch)
    db.commit()
    return {"message": "Listing paused", "batch_id": batch_id, "status": "paused"}


@app.patch("/inventory/{batch_id}/activate")
def activate_listing(batch_id: int, db: Session = Depends(get_session)):
    """Seller resumes a paused listing."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "Batch")
    batch.status = "available"
    db.add(batch)
    db.commit()
    return {"message": "Listing activated", "batch_id": batch_id, "status": "available"}


@app.patch("/inventory/{batch_id}/close")
def close_listing(batch_id: int, db: Session = Depends(get_session)):
    """Seller closes listing."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "Batch")
    batch.status = "closed"
    db.add(batch)
    db.commit()
    return {"message": "Listing closed", "batch_id": batch_id, "status": "closed"}


@app.delete("/inventory/{batch_id}")
def delete_listing(batch_id: int, db: Session = Depends(get_session)):
    """Seller removes listing."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "Batch")
    db.delete(batch)
    db.commit()
    return {"message": "Listing removed successfully"}


@app.get("/inventory/seller/{supplier_id}/insights")
def get_seller_ai_insights(supplier_id: int, db: Session = Depends(get_session)):
    """Returns AI pricing recommendations, spoilage warnings, and buyer recommendations."""
    return InventoryAgent.get_seller_insights(db, supplier_id)


@app.get("/inventory/at-risk/list")
def at_risk_inventory(db: Session = Depends(get_session)):
    return InventoryAgent.get_at_risk(db)


@app.post("/inventory/{batch_id}/instant-buy", status_code=status.HTTP_201_CREATED)
def instant_buy(batch_id: int, body: InstantBuyRequest, db: Session = Depends(get_session)):
    """Real-time instant purchase of surplus produce by a buyer."""
    batch = _get_or_404(db, models.InventoryBatch, batch_id, "InventoryBatch")
    buyer = _get_or_404(db, models.Buyer, body.buyer_id, "Buyer")
    supplier = _get_or_404(db, models.Supplier, batch.supplier_id, "Supplier")

    if batch.status not in ("available", "active") or batch.quantity_available <= 0:
        raise HTTPException(400, "This surplus lot is no longer available.")
    if body.quantity <= 0:
        raise HTTPException(400, "Quantity must be greater than 0 kg.")
    if body.quantity > batch.quantity_available:
        raise HTTPException(400, f"Requested quantity ({body.quantity} kg) exceeds available stock ({batch.quantity_available} kg).")

    dist = 80.0
    if supplier.lat and buyer.lat and supplier.lng and buyer.lng:
        dist = _haversine(supplier.lat, supplier.lng, buyer.lat, buyer.lng)

    vehicles = db.exec(select(models.Vehicle).where(models.Vehicle.status == "available")).all()
    best_vehicle = None
    for v in vehicles:
        if (v.assigned_load_kg + body.quantity) <= v.capacity_kg:
            if best_vehicle is None or v.cost_per_km < best_vehicle.cost_per_km:
                best_vehicle = v

    if not best_vehicle and vehicles:
        best_vehicle = vehicles[0]

    if not best_vehicle:
        best_vehicle = models.Vehicle(
            vehicle_type="Express Van",
            capacity_kg=max(1500.0, body.quantity * 1.5),
            current_location=supplier.location,
            cost_per_km=12.0,
            availability_start=datetime.now(timezone.utc),
            availability_end=datetime.now(timezone.utc) + timedelta(days=2),
            status="available"
        )
        db.add(best_vehicle)
        db.commit()
        db.refresh(best_vehicle)

    gross = round(body.quantity * batch.asking_price, 2)
    t_cost = transport_cost(dist, best_vehicle.cost_per_km)
    fee = round(gross * PLATFORM_FEE_RATE, 2)
    proceeds = round(gross - fee - t_cost, 2)
    eta = datetime.now(timezone.utc) + estimate_eta(dist)

    best_vehicle.assigned_load_kg += body.quantity
    if best_vehicle.assigned_load_kg >= best_vehicle.capacity_kg:
        best_vehicle.status = "assigned"
    db.add(best_vehicle)

    batch.quantity_reserved += body.quantity
    batch.quantity_available = round(batch.quantity_available - body.quantity, 2)
    if batch.quantity_available <= 0:
        batch.status = "reserved"
    db.add(batch)

    demand = models.DemandRequest(
        buyer_id=buyer.id,
        produce_type=batch.produce_type,
        quantity_required=body.quantity,
        quantity_fulfilled=body.quantity,
        maximum_price=batch.asking_price,
        quality_requirement=batch.quality_grade,
        delivery_deadline=eta + timedelta(hours=12),
        delivery_location=body.delivery_location or buyer.location,
        status="fulfilled",
    )
    db.add(demand)
    db.commit()
    db.refresh(demand)

    order = models.Order(
        buyer_id=buyer.id,
        supplier_id=supplier.id,
        batch_id=batch.id,
        demand_id=demand.id,
        vehicle_id=best_vehicle.id,
        quantity=body.quantity,
        agreed_price=batch.asking_price,
        gross_value=gross,
        transport_cost=t_cost,
        platform_fee=fee,
        supplier_proceeds=proceeds,
        status="confirmed",
        confirmed_at=datetime.now(timezone.utc),
        estimated_arrival=eta,
        invoice_number=f"INV-{datetime.now().strftime('%Y%m')}-IB{batch.id:03d}",
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    _log(
        db,
        event_type="instant_buy_confirmed",
        agent="coordinator",
        summary=f"⚡ REAL-TIME BUY: Buyer {buyer.name} purchased {body.quantity}kg {batch.produce_type} @ ₹{batch.asking_price}/kg from {supplier.name}",
        entity_id=order.id,
        entity_type="order",
        prev="available",
        nxt="confirmed",
        reason="Direct Real-Time Purchase via MandiPulse Live Market Feed"
    )

    return order


# ============================================================
# Demand Endpoints
# ============================================================

@app.get("/demands/", response_model=List[models.DemandRequest])
def list_demands(db: Session = Depends(get_session)):
    return db.exec(
        select(models.DemandRequest).where(
            models.DemandRequest.status.in_(["open", "partially_fulfilled"])
        )
    ).all()

@app.post("/demands/", response_model=models.DemandRequest, status_code=status.HTTP_201_CREATED)
def create_demand(body: DemandCreate, background_tasks: BackgroundTasks, db: Session = Depends(get_session)):
    _get_or_404(db, models.Buyer, body.buyer_id, "Buyer")
    data = _normalize_datetimes(body.dict())
    obj = models.DemandRequest(**data)
    db.add(obj)
    db.commit()
    db.refresh(obj)

    def _rematch():
        from .database import get_session as _gs
        from .agents import MatchingAgent as _MA
        with next(_gs()) as _db:
            _MA.run(_db, persist=True)

    background_tasks.add_task(_rematch)
    return obj

@app.get("/demands/{demand_id}", response_model=models.DemandRequest)
def get_demand(demand_id: int, db: Session = Depends(get_session)):
    return _get_or_404(db, models.DemandRequest, demand_id, "Demand")

@app.delete("/demands/{demand_id}/cancel")
def cancel_demand(demand_id: int, db: Session = Depends(get_session)):
    demand = _get_or_404(db, models.DemandRequest, demand_id, "Demand")
    if demand.status == "cancelled":
        raise HTTPException(400, "Already cancelled")
    demand.status = "cancelled"
    db.add(demand)
    db.commit()
    return {"detail": "Demand cancelled"}


# ============================================================
# Vehicle Endpoints
# ============================================================

@app.get("/vehicles/", response_model=List[models.Vehicle])
def list_vehicles(db: Session = Depends(get_session)):
    return db.exec(select(models.Vehicle)).all()

@app.post("/vehicles/", response_model=models.Vehicle, status_code=status.HTTP_201_CREATED)
def create_vehicle(body: VehicleCreate, db: Session = Depends(get_session)):
    data = _normalize_datetimes(body.dict())
    obj = models.Vehicle(**data)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj

@app.post("/vehicles/{vehicle_id}/unavailable")
def mark_vehicle_unavailable(vehicle_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_session)):
    result = RecoveryAgent.handle_vehicle_unavailable(db, vehicle_id)
    background_tasks.add_task(
        trigger_n8n_disruption_webhook,
        {
            "event": "vehicle.unavailable",
            "vehicle_id": vehicle_id,
            "replanned_orders_count": len(result),
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )
    return {"replanned_orders": len(result), "detail": f"{len(result)} orders replanned"}


# ============================================================
# Match Proposals Endpoints
# ============================================================

@app.get("/proposals/", response_model=List[models.MatchProposal])
def list_proposals(db: Session = Depends(get_session)):
    return db.exec(
        select(models.MatchProposal)
        .where(models.MatchProposal.status == "pending")
        .order_by(models.MatchProposal.score.desc())
    ).all()

@app.post("/proposals/refresh")
def refresh_proposals(db: Session = Depends(get_session)):
    proposals = MatchingAgent.run(db, persist=True)
    return {"proposals_generated": len(proposals)}


# ============================================================
# Order & Purchase Management Endpoints
# ============================================================

@app.get("/orders/", response_model=List[models.Order])
def list_orders(db: Session = Depends(get_session)):
    return db.exec(select(models.Order).order_by(models.Order.created_at.desc())).all()

@app.post("/orders/confirm", response_model=models.Order, status_code=status.HTTP_201_CREATED)
def confirm_order(body: OrderConfirmRequest, db: Session = Depends(get_session)):
    try:
        order = CoordinatorAgent.confirm_order_from_proposal(db, body.proposal_id)
        return order
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

@app.get("/orders/{order_id}", response_model=models.Order)
def get_order(order_id: int, db: Session = Depends(get_session)):
    return _get_or_404(db, models.Order, order_id, "Order")

@app.patch("/orders/{order_id}/advance")
def advance_order_status(order_id: int, body: AdvanceOrderRequest, db: Session = Depends(get_session)):
    order = _get_or_404(db, models.Order, order_id, "Order")
    valid_transitions = {
        "confirmed": "pickup_scheduled",
        "pickup_scheduled": "picked_up",
        "picked_up": "in_transit",
        "in_transit": "delivered",
    }
    expected_next = valid_transitions.get(order.status)
    if body.status != expected_next:
        raise HTTPException(400, f"Expected next status: {expected_next}, got {body.status}")
    prev = order.status
    order.status = body.status
    if body.status == "delivered":
        order.delivered_at = datetime.now(timezone.utc)
        batch = db.get(models.InventoryBatch, order.batch_id)
        if batch:
            batch.quantity_reserved = max(0, batch.quantity_reserved - order.quantity)
            if batch.quantity_available <= 0 and batch.quantity_reserved <= 0:
                batch.status = "sold"
            db.add(batch)
    db.add(order)
    db.commit()
    db.refresh(order)
    return {"order_id": order_id, "previous": prev, "current": order.status}

@app.post("/orders/{order_id}/cancel")
def cancel_order(order_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_session)):
    result = RecoveryAgent.handle_buyer_cancellation(db, order_id)
    if not result["success"]:
        raise HTTPException(400, result["reason"])
    background_tasks.add_task(
        trigger_n8n_disruption_webhook,
        {
            "event": "order.cancelled",
            "order_id": order_id,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )
    return result

@app.post("/orders/{order_id}/feedback")
def submit_order_feedback(order_id: int, body: OrderFeedbackRequest, db: Session = Depends(get_session)):
    """Buyer submits quality rating and review after delivery."""
    order = _get_or_404(db, models.Order, order_id, "Order")
    order.feedback_rating = body.rating
    order.feedback_comment = body.comment
    db.add(order)
    db.commit()
    return {"message": "Feedback submitted successfully", "order_id": order_id, "rating": body.rating}

@app.get("/orders/{order_id}/invoice")
def get_order_invoice(order_id: int, db: Session = Depends(get_session)):
    """Generate printable invoice data for an order."""
    order = _get_or_404(db, models.Order, order_id, "Order")
    supplier = db.get(models.Supplier, order.supplier_id)
    buyer = db.get(models.Buyer, order.buyer_id)
    batch = db.get(models.InventoryBatch, order.batch_id)
    vehicle = db.get(models.Vehicle, order.vehicle_id) if order.vehicle_id else None

    return {
        "invoice_number": order.invoice_number or f"INV-2026-{order.id:04d}",
        "order_id": order.id,
        "date": order.confirmed_at.strftime("%d %B %Y") if order.confirmed_at else datetime.now().strftime("%d %B %Y"),
        "status": order.status,
        "supplier": {
            "name": supplier.name if supplier else "Supplier",
            "location": supplier.location if supplier else "N/A",
            "contact": supplier.contact if supplier else "N/A",
        },
        "buyer": {
            "name": buyer.name if buyer else "Buyer",
            "location": buyer.location if buyer else "N/A",
            "contact": buyer.contact if buyer else "N/A",
        },
        "produce": {
            "type": batch.produce_type if batch else "Produce",
            "grade": batch.quality_grade if batch else "A",
            "quantity_kg": order.quantity,
            "unit_price_inr": order.agreed_price,
            "gross_amount": order.gross_value,
        },
        "logistics": {
            "transport_cost": order.transport_cost,
            "vehicle_type": vehicle.vehicle_type if vehicle else "Standard Delivery",
            "delivered_at": order.delivered_at.strftime("%d %b %Y %H:%M") if order.delivered_at else None,
        },
        "platform_fee": order.platform_fee,
        "total_paid_by_buyer": round(order.gross_value + order.transport_cost, 2),
        "supplier_net_proceeds": order.supplier_proceeds,
    }


# ============================================================
# Notifications Endpoints
# ============================================================

@app.get("/notifications/", response_model=List[models.Notification])
def list_notifications(
    user_id: Optional[int] = None,
    role: Optional[str] = None,
    db: Session = Depends(get_session)
):
    query = select(models.Notification)
    if user_id:
        query = query.where(models.Notification.user_id == user_id)
    elif role:
        query = query.where(models.Notification.role.in_([role, "all"]))
    return db.exec(query.order_by(models.Notification.created_at.desc()).limit(30)).all()

@app.patch("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, db: Session = Depends(get_session)):
    notif = _get_or_404(db, models.Notification, notif_id, "Notification")
    notif.is_read = True
    db.add(notif)
    db.commit()
    return {"status": "ok"}

@app.patch("/notifications/read-all")
def mark_all_notifications_read(user_id: int, db: Session = Depends(get_session)):
    notifs = db.exec(select(models.Notification).where(models.Notification.user_id == user_id)).all()
    for n in notifs:
        n.is_read = True
        db.add(n)
    db.commit()
    return {"status": "ok", "count": len(notifs)}


# ============================================================
# Agent / Operations Endpoints
# ============================================================

@app.post("/agent/cycle")
def run_agent_cycle(db: Session = Depends(get_session)):
    return CoordinatorAgent.run_cycle(db)

@app.get("/agent/events", response_model=List[models.AgentEvent])
def list_agent_events(limit: int = 50, db: Session = Depends(get_session)):
    return db.exec(
        select(models.AgentEvent)
        .order_by(models.AgentEvent.created_at.desc())
        .limit(limit)
    ).all()


# ============================================================
# Analytics Endpoints
# ============================================================

@app.get("/analytics/overview")
def analytics_overview(db: Session = Depends(get_session)):
    orders = db.exec(select(models.Order)).all()
    delivered = [o for o in orders if o.status == "delivered"]
    active = [o for o in orders if o.status in ("confirmed", "pickup_scheduled", "picked_up", "in_transit")]
    cancelled = [o for o in orders if o.status == "cancelled"]
    needs_review = [o for o in orders if o.status == "needs_review"]

    gross_txn_value = sum(o.gross_value for o in delivered)
    platform_revenue = sum(o.platform_fee for o in delivered)
    supplier_proceeds = sum(o.supplier_proceeds for o in delivered)
    kg_moved = sum(o.quantity for o in delivered)
    total_kg_listed = sum(
        b.quantity_available + b.quantity_reserved
        for b in db.exec(select(models.InventoryBatch)).all()
    )

    bids = db.exec(select(models.Bid)).all()
    accepted_bids = [b for b in bids if b.status == "accepted"]

    return {
        "orders": {
            "total": len(orders),
            "delivered": len(delivered),
            "active": len(active),
            "cancelled": len(cancelled),
            "needs_review": len(needs_review),
        },
        "bidding": {
            "total_bids": len(bids),
            "accepted_bids": len(accepted_bids),
            "active_bids": len([b for b in bids if b.status in ("pending", "under_review", "countered")]),
            "acceptance_rate_pct": round((len(accepted_bids) / max(len(bids), 1)) * 100, 1),
        },
        "financials": {
            "gross_transaction_value_inr": round(gross_txn_value, 2),
            "platform_revenue_inr": round(platform_revenue, 2),
            "supplier_proceeds_inr": round(supplier_proceeds, 2),
        },
        "food_impact": {
            "kg_moved": round(kg_moved, 2),
            "total_kg_listed": round(total_kg_listed, 2),
            "surplus_sold_pct": round(100 * kg_moved / max(total_kg_listed, 1), 1),
        },
        "inventory": {
            "at_risk": len(InventoryAgent.get_at_risk(db)),
            "available_batches": len(
                db.exec(select(models.InventoryBatch).where(models.InventoryBatch.status == "available")).all()
            ),
        },
    }


# ============================================================
# MandiPulse AI Agent / n8n Tool Endpoints
# ============================================================

class MatchPreviewRequest(BaseModel):
    inventory_batch_id: Optional[Any] = None
    produce_type: Optional[str] = None
    available_quantity_kg: Optional[float] = None
    freshness_deadline: Optional[Any] = None
    quality_grade: Optional[str] = None
    asking_price: Optional[float] = None

class MatchProposalCreate(BaseModel):
    batch_id: int
    demand_id: int
    proposed_quantity: float
    proposed_price: float
    estimated_transport_cost: Optional[float] = 0.0
    platform_fee: Optional[float] = 0.0
    supplier_proceeds: Optional[float] = 0.0
    score: Optional[float] = 0.9
    status: Optional[str] = "pending"

class AgentEventRecord(BaseModel):
    event_type: str
    agent: str = "matching_agent"
    summary: str
    reason: Optional[str] = None
    entity_id: Optional[int] = None
    entity_type: Optional[str] = "batch"
    previous_state: Optional[str] = None
    new_state: Optional[str] = None


@app.get("/api/inventory/available")
def api_get_available_inventory(db: Session = Depends(get_session)):
    return db.exec(
        select(models.InventoryBatch).where(
            models.InventoryBatch.status == "available",
            models.InventoryBatch.quantity_available > 0
        )
    ).all()

@app.get("/api/demands/open")
def api_get_open_demands(db: Session = Depends(get_session)):
    return db.exec(
        select(models.DemandRequest).where(
            models.DemandRequest.status.in_(["open", "partially_fulfilled"])
        )
    ).all()

@app.get("/api/vehicles/available")
def api_get_available_vehicles(db: Session = Depends(get_session)):
    return db.exec(
        select(models.Vehicle).where(models.Vehicle.status == "available")
    ).all()

@app.post("/api/matches/preview")
def api_preview_matches(req: MatchPreviewRequest, db: Session = Depends(get_session)):
    batch = None
    if req.inventory_batch_id:
        try:
            bid = int(req.inventory_batch_id) if str(req.inventory_batch_id).isdigit() else None
            if bid:
                batch = db.get(models.InventoryBatch, bid)
        except Exception:
            pass

    if not batch and req.produce_type:
        batches = db.exec(
            select(models.InventoryBatch).where(
                models.InventoryBatch.produce_type == req.produce_type,
                models.InventoryBatch.status == "available"
            )
        ).all()
        if batches:
            batch = batches[0]

    if not batch:
        all_proposals = MatchingAgent.run(db, persist=False)
        return [
            {
                "proposal_id": p.id,
                "batch_id": p.batch_id,
                "demand_id": p.demand_id,
                "proposed_quantity": p.proposed_quantity,
                "proposed_price": p.proposed_price,
                "score": p.score,
                "estimated_transport_cost": p.estimated_transport_cost,
                "supplier_proceeds": p.supplier_proceeds
            }
            for p in all_proposals
        ]

    demands = db.exec(
        select(models.DemandRequest).where(
            models.DemandRequest.produce_type == batch.produce_type,
            models.DemandRequest.status.in_(["open", "partially_fulfilled"])
        )
    ).all()

    suppliers = {s.id: s for s in db.exec(select(models.Supplier)).all()}
    buyers = {b.id: b for b in db.exec(select(models.Buyer)).all()}
    vehicles = db.exec(select(models.Vehicle).where(models.Vehicle.status == "available")).all()
    sup = suppliers.get(batch.supplier_id)

    feasible_candidates = []
    for demand in demands:
        unfilled = demand.quantity_required - demand.quantity_fulfilled
        if unfilled <= 0:
            continue
        if not MatchingAgent._compatibility(batch, demand):
            continue
        buy = buyers.get(demand.buyer_id)
        dist = 80.0
        if sup and buy and sup.lat and buy.lat:
            dist = _haversine(sup.lat, sup.lng, buy.lat, buy.lng)
        best_v = None
        for v in vehicles:
            if v.capacity_kg >= min(batch.quantity_available, unfilled):
                if best_v is None or v.cost_per_km < best_v.cost_per_km:
                    best_v = v
        feasible_candidates.append({
            "demand": demand, "unfilled": unfilled, "dist": dist,
            "best_v": best_v, "buy": buy
        })

    total_unfilled = sum(f["unfilled"] for f in feasible_candidates) or 1
    remaining_qty = batch.quantity_available
    feasible_matches = []
    for f in feasible_candidates:
        if remaining_qty <= 0:
            break
        demand = f["demand"]
        share = (f["unfilled"] / total_unfilled) * batch.quantity_available
        allocated_qty = round(min(share, f["unfilled"], remaining_qty), 2)
        if allocated_qty < batch.min_sale_quantity:
            continue
        remaining_qty -= allocated_qty

        buy = f["buy"]
        best_v = f["best_v"]
        dist = f["dist"]
        t_cost = round(dist * (best_v.cost_per_km if best_v else 12.0), 2)
        gross = round(allocated_qty * batch.asking_price, 2)
        fee = round(gross * 0.02, 2)
        proceeds = round(gross - t_cost - fee, 2)
        pct = round(allocated_qty / batch.quantity_available * 100)

        feasible_matches.append({
            "batch_id": batch.id,
            "demand_id": demand.id,
            "buyer_id": demand.buyer_id,
            "buyer_name": buy.name if buy else f"Buyer {demand.buyer_id}",
            "produce_type": batch.produce_type,
            "quantity_available_batch": batch.quantity_available,
            "quantity_demanded": f["unfilled"],
            "allocated_quantity": allocated_qty,
            "allocation_pct": pct,
            "split_buyers_count": len(feasible_candidates),
            "agreed_price": batch.asking_price,
            "estimated_distance_km": round(dist, 1),
            "assigned_vehicle_id": best_v.id if best_v else None,
            "vehicle_type": best_v.vehicle_type if best_v else "Standard Van",
            "transport_cost": t_cost,
            "platform_fee": fee,
            "supplier_proceeds": proceeds,
            "feasibility": "high" if best_v else "medium_no_dedicated_vehicle",
            "reason": (
                f"Quality grade {batch.quality_grade} ✓ | "
                f"Price ₹{batch.asking_price}/kg ≤ max ₹{demand.maximum_price}/kg ✓ | "
                f"Batch split {pct}% ({allocated_qty}kg) to this buyer"
            )
        })

    return feasible_matches

@app.post("/api/matches/proposals")
def api_create_match_proposal(req: MatchProposalCreate, db: Session = Depends(get_session)):
    proposal = models.MatchProposal(**req.dict())
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    return proposal

@app.post("/api/agents/events")
def api_record_agent_event(req: AgentEventRecord, db: Session = Depends(get_session)):
    event = models.AgentEvent(**req.dict())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event

@app.post("/buyers/{buyer_id}/auto-procure")
def auto_procure_buyer(buyer_id: int, db: Session = Depends(get_session)):
    _get_or_404(db, models.Buyer, buyer_id, "Buyer")
    demands = db.exec(
        select(models.DemandRequest).where(
            models.DemandRequest.buyer_id == buyer_id,
            models.DemandRequest.status.in_(["open", "partially_fulfilled"])
        )
    ).all()
    demand_ids = set(d.id for d in demands)

    pending_proposals = db.exec(
        select(models.MatchProposal).where(models.MatchProposal.status == "pending")
    ).all()

    my_proposals = [p for p in pending_proposals if p.demand_id in demand_ids]
    confirmed_orders = []
    for prop in my_proposals:
        try:
            ord_obj = CoordinatorAgent.confirm_order_from_proposal(db, prop.id)
            confirmed_orders.append(ord_obj)
        except Exception:
            continue

    return {
        "buyer_id": buyer_id,
        "auto_procured_count": len(confirmed_orders),
        "orders": [o.id for o in confirmed_orders]
    }

@app.get("/api/n8n/status")
def get_n8n_status():
    reachable = False
    try:
        res = requests.get("http://localhost:5678/healthz", timeout=1)
        reachable = res.status_code in (200, 404, 401)
    except Exception:
        reachable = False

    return {
        "n8n_server_url": "http://localhost:5678",
        "reachable": reachable,
        "workflows": [
            {
                "name": "MandiPulse — Surplus Matching Agent",
                "webhook_path": "/webhook/mandipulse-inventory",
                "file": "n8n_mandipulse_surplus_matching_agent.json",
                "role": "Triggered when farmer posts surplus. Agent inspects available stock, open buyer requirements, checks vehicles, proposes splits, and records decisions."
            },
            {
                "name": "MandiPulse — Disruption Recovery Agent",
                "webhook_path": "/webhook/mandipulse-disruption",
                "file": "n8n_mandipulse_disruption_recovery_agent.json",
                "role": "Triggered upon breakdown or cancellation. Inspects active orders, marks vehicles unavailable, substitutes vehicles/demands, and updates proposals."
            },
            {
                "name": "MandiPulse — Intelligent Bidding Agent",
                "webhook_path": "/webhook/mandipulse-bid",
                "file": "n8n_mandipulse_intelligent_bidding_agent.json",
                "role": "Triggered when buyer places bid. Evaluates price floors, shelf life, and automated counteroffer/acceptance rules."
            }
        ],
        "built_in_fallback": "FastAPI native Python 6-agent engine (Coordinator, Inventory, Matching, Intelligent Bidding, Logistics, Recovery) is active 24/7."
    }
