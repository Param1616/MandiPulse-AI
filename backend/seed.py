"""
Seed realistic demo data for MandiPulse AI.
Includes suppliers, buyers, authenticated users, inventory batches with price floors,
demand requests, vehicles, sample bids, and initial agent events.
"""

from datetime import datetime, timedelta, timezone
from sqlmodel import Session, select
from .database import engine, create_db_and_tables
from .models import (
    Supplier, Buyer, User, InventoryBatch, DemandRequest, Vehicle,
    Bid, BidAuditLog, Order, Notification, AgentEvent
)
from .auth import hash_password


SUPPLIERS = [
    {"name": "Sharma Tomato Farm", "location": "Nashik, MH", "lat": 19.9975, "lng": 73.7898, "contact": "+91-98201-11111"},
    {"name": "Patel Potato Traders", "location": "Agra, UP", "lat": 27.1767, "lng": 78.0081, "contact": "+91-98201-22222"},
    {"name": "Green Valley Onions", "location": "Pune, MH", "lat": 18.5204, "lng": 73.8567, "contact": "+91-98201-33333"},
    {"name": "Punjab Fresh Spinach", "location": "Ludhiana, PB", "lat": 30.9010, "lng": 75.8573, "contact": "+91-98201-44444"},
    {"name": "KR Banana Orchards", "location": "Coimbatore, TN", "lat": 11.0168, "lng": 76.9558, "contact": "+91-98201-55555"},
]

BUYERS = [
    {"name": "Mumbai Retail Mart", "buyer_type": "retailer", "location": "Mumbai, MH", "lat": 19.0760, "lng": 72.8777, "contact": "+91-99100-11111"},
    {"name": "IIT Bombay Hostel Kitchen", "buyer_type": "kitchen", "location": "Powai, MH", "lat": 19.1334, "lng": 72.9133, "contact": "+91-99100-22222"},
    {"name": "FreshMart Superstore", "buyer_type": "retailer", "location": "Thane, MH", "lat": 19.2183, "lng": 72.9781, "contact": "+91-99100-33333"},
    {"name": "Hotel Grand Catering", "buyer_type": "kitchen", "location": "Pune, MH", "lat": 18.5204, "lng": 73.8567, "contact": "+91-99100-44444"},
    {"name": "Quick Grocery Chain", "buyer_type": "retailer", "location": "Nashik, MH", "lat": 19.9975, "lng": 73.7898, "contact": "+91-99100-55555"},
]

VEHICLES = [
    {"vehicle_type": "Refrigerated Truck", "capacity_kg": 5000, "current_location": "Nashik, MH", "lat": 19.9975, "lng": 73.7898, "cost_per_km": 12.0},
    {"vehicle_type": "Mini Van", "capacity_kg": 800, "current_location": "Pune, MH", "lat": 18.5204, "lng": 73.8567, "cost_per_km": 7.0},
    {"vehicle_type": "Pickup Truck", "capacity_kg": 2000, "current_location": "Mumbai, MH", "lat": 19.0760, "lng": 72.8777, "cost_per_km": 9.5},
    {"vehicle_type": "Refrigerated Truck", "capacity_kg": 4000, "current_location": "Agra, UP", "lat": 27.1767, "lng": 78.0081, "cost_per_km": 11.0},
    {"vehicle_type": "Mini Van", "capacity_kg": 600, "current_location": "Thane, MH", "lat": 19.2183, "lng": 72.9781, "cost_per_km": 6.5},
]

def _batches(supplier_ids, now=None):
    if now is None:
        now = datetime.now(timezone.utc)
    return [
        # Tomatoes – high urgency (expires in 24 h)
        dict(
            supplier_id=supplier_ids[0],
            produce_type="Tomatoes",
            category="Vegetables",
            quantity_available=500.0,
            quantity_reserved=0.0,
            quality_grade="B",
            asking_price=18.0,
            min_acceptable_price=15.0,
            auto_accept_bids=True,
            auto_counter_bids=True,
            counter_price_threshold=16.5,
            usable_until=now + timedelta(hours=24),
            min_sale_quantity=50.0,
            pickup_location="Nashik Mandi Yard 4",
            status="available",
            description="Fresh farm tomatoes, Grade B, slightly ripe. Excellent for sauces, purees, catering.",
        ),
        # Tomatoes – premium Grade A
        dict(
            supplier_id=supplier_ids[0],
            produce_type="Tomatoes",
            category="Vegetables",
            quantity_available=200.0,
            quantity_reserved=0.0,
            quality_grade="A",
            asking_price=22.0,
            min_acceptable_price=19.0,
            auto_accept_bids=False,
            auto_counter_bids=True,
            counter_price_threshold=20.5,
            usable_until=now + timedelta(hours=72),
            min_sale_quantity=30.0,
            pickup_location="Nashik Packhouse 1",
            status="available",
            description="Crisp salad tomatoes Grade A, firm skin, harvest today.",
        ),
        # Potatoes
        dict(
            supplier_id=supplier_ids[1],
            produce_type="Potatoes",
            category="Vegetables",
            quantity_available=1000.0,
            quantity_reserved=0.0,
            quality_grade="A",
            asking_price=14.0,
            min_acceptable_price=12.0,
            auto_accept_bids=True,
            auto_counter_bids=True,
            counter_price_threshold=13.0,
            usable_until=now + timedelta(days=7),
            min_sale_quantity=100.0,
            pickup_location="Agra Cold Storage 2",
            status="available",
            description="High starch Jyoti potatoes, dry and clean sorted.",
        ),
        # Onions
        dict(
            supplier_id=supplier_ids[2],
            produce_type="Onions",
            category="Vegetables",
            quantity_available=750.0,
            quantity_reserved=0.0,
            quality_grade="B",
            asking_price=20.0,
            min_acceptable_price=17.0,
            auto_accept_bids=True,
            auto_counter_bids=True,
            counter_price_threshold=18.5,
            usable_until=now + timedelta(days=5),
            min_sale_quantity=50.0,
            pickup_location="Pune APMC Market Gate 3",
            status="available",
            description="Medium red onions, well cured and dry.",
        ),
        # Spinach – critical urgency
        dict(
            supplier_id=supplier_ids[3],
            produce_type="Spinach",
            category="Herbs",
            quantity_available=120.0,
            quantity_reserved=0.0,
            quality_grade="A",
            asking_price=30.0,
            min_acceptable_price=24.0,
            auto_accept_bids=True,
            auto_counter_bids=True,
            counter_price_threshold=26.0,
            usable_until=now + timedelta(hours=8),
            min_sale_quantity=10.0,
            pickup_location="Ludhiana Farm Gate",
            status="available",
            description="Hydroponic crisp palak leaves, harvest morning.",
        ),
        # Bananas
        dict(
            supplier_id=supplier_ids[4],
            produce_type="Bananas",
            category="Fruits",
            quantity_available=600.0,
            quantity_reserved=0.0,
            quality_grade="A",
            asking_price=25.0,
            min_acceptable_price=21.0,
            auto_accept_bids=False,
            auto_counter_bids=True,
            counter_price_threshold=23.0,
            usable_until=now + timedelta(days=3),
            min_sale_quantity=50.0,
            pickup_location="Coimbatore Ripening Unit 1",
            status="available",
            description="Robusta bananas, turning yellow, sweet and unblemished.",
        ),
    ]


def _demands(buyer_ids):
    return [
        dict(buyer_id=buyer_ids[0], produce_type="Tomatoes", quantity_required=200.0,
             maximum_price=22.0, quality_requirement="A,B", delivery_deadline=now + timedelta(hours=20), delivery_location="Mumbai, MH"),
        dict(buyer_id=buyer_ids[1], produce_type="Tomatoes", quantity_required=150.0,
             maximum_price=20.0, quality_requirement="B", delivery_deadline=now + timedelta(hours=18), delivery_location="Powai, MH"),
        dict(buyer_id=buyer_ids[2], produce_type="Potatoes", quantity_required=500.0,
             maximum_price=16.0, quality_requirement="A,B", delivery_deadline=now + timedelta(days=2), delivery_location="Thane, MH"),
        dict(buyer_id=buyer_ids[3], produce_type="Onions", quantity_required=300.0,
             maximum_price=22.0, quality_requirement="A,B", delivery_deadline=now + timedelta(days=3), delivery_location="Pune, MH"),
        dict(buyer_id=buyer_ids[4], produce_type="Bananas", quantity_required=200.0,
             maximum_price=28.0, quality_requirement="A", delivery_deadline=now + timedelta(days=2), delivery_location="Nashik, MH"),
        dict(buyer_id=buyer_ids[2], produce_type="Spinach", quantity_required=80.0,
             maximum_price=35.0, quality_requirement="A", delivery_deadline=now + timedelta(hours=6), delivery_location="Thane, MH"),
    ]


def seed():
    create_db_and_tables()

    with Session(engine) as db:
        # Check if users already exist
        existing_user = db.exec(select(User)).first()
        if existing_user:
            print("Database already seeded with authenticated users. Skipping.")
            return

        # ----- 1. Suppliers -----
        supplier_objs = []
        for s in SUPPLIERS:
            obj = Supplier(**s)
            db.add(obj)
            supplier_objs.append(obj)
        db.commit()
        for o in supplier_objs:
            db.refresh(o)
        s_ids = [o.id for o in supplier_objs]

        # ----- 2. Buyers -----
        buyer_objs = []
        for b in BUYERS:
            obj = Buyer(**b)
            db.add(obj)
            buyer_objs.append(obj)
        db.commit()
        for o in buyer_objs:
            db.refresh(o)
        b_ids = [o.id for o in buyer_objs]

        # ----- 3. Authenticated Users (RBAC) -----
        demo_users = [
            # Primary Demo Seller
            User(
                name="Ramesh Sharma (Farmer)",
                email="farmer@mandipulse.com",
                hashed_password=hash_password("Password123!"),
                role="seller",
                phone="+91-98201-11111",
                company_name="Sharma Tomato Farm",
                location="Nashik, MH",
                supplier_id=s_ids[0],
            ),
            # Primary Demo Buyer
            User(
                name="Priya Patel (Procurement)",
                email="buyer@mandipulse.com",
                hashed_password=hash_password("Password123!"),
                role="buyer",
                phone="+91-99100-11111",
                company_name="Mumbai Retail Mart",
                location="Mumbai, MH",
                buyer_id=b_ids[0],
            ),
            # Secondary Seller
            User(
                name="Suresh Patel",
                email="patel@mandipulse.com",
                hashed_password=hash_password("Password123!"),
                role="seller",
                phone="+91-98201-22222",
                company_name="Patel Potato Traders",
                location="Agra, UP",
                supplier_id=s_ids[1],
            ),
            # Secondary Buyer (Hostel Kitchen)
            User(
                name="Chef Anand",
                email="kitchen@mandipulse.com",
                hashed_password=hash_password("Password123!"),
                role="buyer",
                phone="+91-99100-22222",
                company_name="IIT Bombay Hostel Kitchen",
                location="Powai, MH",
                buyer_id=b_ids[1],
            ),
        ]
        for u in demo_users:
            db.add(u)
        db.commit()
        for u in demo_users:
            db.refresh(u)

        # ----- 4. Vehicles -----
        avail_start = now - timedelta(hours=2)
        avail_end = now + timedelta(days=14)
        for v in VEHICLES:
            obj = Vehicle(**v, availability_start=avail_start, availability_end=avail_end)
            db.add(obj)
        db.commit()

        # ----- 5. Inventory Batches -----
        batch_objs = []
        for batch_data in _batches(s_ids, now):
            b_obj = InventoryBatch(**batch_data)
            db.add(b_obj)
            batch_objs.append(b_obj)
        db.commit()
        for b in batch_objs:
            db.refresh(b)

        # ----- 6. Demand Requests -----
        for demand_data in _demands(b_ids):
            db.add(DemandRequest(**demand_data))
        db.commit()

        # ----- 7. Seed Sample Interactive Bids -----
        # Bid 1: Pending buyer bid on Sharma's Tomatoes (Listing 1)
        # Buyer offers ₹17/kg for 150kg (Listing price is ₹18, min acceptable is ₹15) -> AI recommends ACCEPT
        bid1 = Bid(
            listing_id=batch_objs[0].id,
            buyer_id=b_ids[0],
            buyer_user_id=demo_users[1].id,
            requested_quantity=150.0,
            offered_price_per_kg=17.0,
            total_offer_value=150.0 * 17.0,
            delivery_preference="delivery",
            desired_delivery_date=now + timedelta(hours=18),
            delivery_location="Mumbai Central Hub, MH",
            max_budget=3000.0,
            status="pending",
            ai_recommendation="accept",
            ai_reasoning="Offer of ₹17.0/kg satisfies seller minimum floor of ₹15.0/kg (94% of asking price). Produce expires in 24h — fast turnaround reduces spoilage loss risk to near zero.",
            ai_confidence=0.94,
            expires_at=now + timedelta(hours=12),
        )
        db.add(bid1)

        # Bid 2: Countered bid on Listing 1 from Buyer 2
        # Buyer offered ₹14/kg (below floor of ₹15) -> Seller countered with ₹16/kg
        bid2 = Bid(
            listing_id=batch_objs[0].id,
            buyer_id=b_ids[1],
            buyer_user_id=demo_users[3].id,
            requested_quantity=100.0,
            offered_price_per_kg=14.0,
            total_offer_value=100.0 * 14.0,
            delivery_preference="delivery",
            desired_delivery_date=now + timedelta(hours=16),
            delivery_location="Powai Kitchen, MH",
            max_budget=1600.0,
            status="countered",
            counter_price_per_kg=16.0,
            counter_quantity=100.0,
            counter_notes="Cannot accept ₹14/kg as it is below our break-even farm cost. Counter-offered at ₹16.0/kg for prompt morning delivery.",
            ai_recommendation="counter",
            ai_reasoning="Buyer offer of ₹14/kg is below authorized floor of ₹15/kg. AI recommends counteroffer at ₹16/kg to preserve margin while incentivizing closure.",
            ai_confidence=0.88,
            expires_at=now + timedelta(hours=8),
        )
        db.add(bid2)

        # Bid 3: Accepted bid on Listing 2 (Tomatoes Grade A)
        # Buyer offered ₹21/kg for 50kg
        bid3 = Bid(
            listing_id=batch_objs[1].id,
            buyer_id=b_ids[0],
            buyer_user_id=demo_users[1].id,
            requested_quantity=50.0,
            offered_price_per_kg=21.0,
            total_offer_value=50.0 * 21.0,
            delivery_preference="delivery",
            desired_delivery_date=now + timedelta(hours=24),
            delivery_location="Mumbai Retail Mart",
            max_budget=1200.0,
            status="accepted",
            ai_recommendation="accept",
            ai_reasoning="Offer meets high-grade criteria and exceeds seller reserve price.",
            ai_confidence=0.96,
            expires_at=now + timedelta(hours=24),
        )
        db.add(bid3)
        db.commit()
        db.refresh(bid1)
        db.refresh(bid2)
        db.refresh(bid3)

        # Audit logs for the bids
        db.add(BidAuditLog(
            bid_id=bid1.id,
            action="placed",
            actor_role="buyer",
            actor_name="Priya Patel",
            details="Buyer placed initial bid for 150kg @ ₹17.0/kg (Total: ₹2,550).",
        ))
        db.add(BidAuditLog(
            bid_id=bid1.id,
            action="evaluated",
            actor_role="ai_agent",
            actor_name="Intelligent Bidding Agent",
            details="AI evaluated bid: recommended ACCEPT (Score: 0.94, Above floor ₹15.0/kg).",
        ))
        db.add(BidAuditLog(
            bid_id=bid2.id,
            action="countered",
            actor_role="seller",
            actor_name="Ramesh Sharma",
            details="Seller issued counteroffer: ₹16.0/kg for 100kg.",
        ))
        db.add(BidAuditLog(
            bid_id=bid3.id,
            action="accepted",
            actor_role="seller",
            actor_name="Ramesh Sharma",
            details="Bid accepted! 50kg reserved from inventory.",
        ))

        # Sample Notifications
        db.add(Notification(
            user_id=demo_users[0].id,
            role="seller",
            title="New Bid Received",
            message="Mumbai Retail Mart placed a bid of ₹17/kg for 150kg Tomatoes.",
            type="bid_received",
            link="/seller",
        ))
        db.add(Notification(
            user_id=demo_users[1].id,
            role="buyer",
            title="Counteroffer Received",
            message="Sharma Tomato Farm counteroffered ₹16/kg for your 100kg Tomatoes bid.",
            type="bid_countered",
            link="/buyer",
        ))

        # Initial Agent Events
        events = [
            AgentEvent(
                event_type="system_startup",
                entity_type="system",
                agent="coordinator",
                summary="MandiPulse AI system initialized with verified RBAC security & autonomous bidding mesh",
                new_state="running",
            ),
            AgentEvent(
                event_type="surplus_detected",
                entity_id=batch_objs[0].id,
                entity_type="batch",
                agent="inventory",
                summary="500 kg Tomatoes detected as high-urgency surplus (expires <24 h) — automated bidding active",
                new_state="at_risk",
            ),
            AgentEvent(
                event_type="bid_evaluated",
                entity_id=bid1.id,
                entity_type="bid",
                agent="bidding",
                summary=f"AI Bidding Agent evaluated Bid #{bid1.id} (150kg @ ₹17/kg): ACCEPT recommended",
                new_state="pending",
                reason="Offer ₹17/kg is 94% of asking price and well above seller floor of ₹15/kg.",
            ),
        ]
        for ev in events:
            db.add(ev)
        db.commit()

        print("✅ Seed complete: RBAC demo users, inventory price floors, vehicles, and interactive bids seeded.")


if __name__ == "__main__":
    seed()
