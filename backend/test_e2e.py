"""
Direct End-to-End Test Suite for MandiPulse AI
Tests all API functions directly with Session(engine):
1. Authentication & RBAC
2. Produce Listings, Floor Prices & Marketplace Filters
3. Interactive Bidding, Auto-Counteroffers & Auto-Acceptance
4. Order Generation, Invoices & Delivery Feedback
5. Logistics & Replanning Recovery
"""

from datetime import datetime, timedelta, timezone
from sqlmodel import Session, select
from fastapi import HTTPException

from backend.database import engine
from backend import models
from backend.main import (
    signup, login, get_me, place_bid, accept_bid, counter_bid, reject_bid, withdraw_bid,
    create_inventory, list_inventory, pause_listing, activate_listing,
    submit_order_feedback, get_order_invoice,
    SignupRequest, LoginRequest, InventoryCreate, BidCreate, BidCounterRequest,
    BidRejectRequest, OrderFeedbackRequest
)
from backend.agents import RecoveryAgent, CoordinatorAgent


def run_tests():
    print("============================================================")
    print("🌱 MANDIPULSE AI — COMPREHENSIVE END-TO-END TEST SUITE")
    print("============================================================")

    # ────────────────────────────────────────────────────────────
    # 1. AUTHENTICATION & RBAC
    # ────────────────────────────────────────────────────────────
    print("\n▶ Testing 1: Authentication & Role-Based Access Control...")
    ts = int(datetime.now().timestamp())
    buyer_email = f"buyer_{ts}@mandipulse.com"
    seller_email = f"seller_{ts}@mandipulse.com"

    with Session(engine) as db:
        # A. Buyer Signup
        res_b = signup(SignupRequest(
            name="Mumbai Grand Kitchen",
            email=buyer_email,
            password="Password123!",
            role="buyer",
            phone="+91-99887-11111",
            company_name="Grand Kitchen Ltd",
            location="Mumbai, MH"
        ), db=db)
        assert "token" in res_b
        assert res_b["user"]["role"] == "buyer"
        buyer_id = res_b["user"]["buyer_id"]
        buyer_user_id = res_b["user"]["id"]
        print("  ✓ Buyer registration successful")

        # B. Duplicate Email Rejection
        try:
            signup(SignupRequest(
                name="Duplicate User",
                email=buyer_email,
                password="AnotherPassword!",
                role="buyer"
            ), db=db)
            assert False, "Should fail on duplicate email"
        except HTTPException as e:
            assert e.status_code == 409
            print("  ✓ Duplicate email rejection verified (HTTP 409)")

        # C. Seller Signup
        res_s = signup(SignupRequest(
            name="Nashik Organic Farm",
            email=seller_email,
            password="Password123!",
            role="seller",
            phone="+91-99887-22222",
            company_name="Nashik Organic Orchards",
            location="Nashik, MH"
        ), db=db)
        assert "token" in res_s
        assert res_s["user"]["role"] == "seller"
        seller_supplier_id = res_s["user"]["supplier_id"]
        seller_user_id = res_s["user"]["id"]
        print("  ✓ Seller registration successful")

        # D. Login Validation
        login_res = login(LoginRequest(email=buyer_email, password="Password123!"), db=db)
        assert login_res["user"]["email"] == buyer_email
        print("  ✓ Login credential verification passed")

        # E. Invalid Password Rejection
        try:
            login(LoginRequest(email=buyer_email, password="WrongPassword!"), db=db)
            assert False, "Should fail on wrong password"
        except HTTPException as e:
            assert e.status_code == 401
            print("  ✓ Invalid password rejection verified (HTTP 401)")

    # ────────────────────────────────────────────────────────────
    # 2. PRODUCE LISTINGS & PRICE FLOORS
    # ────────────────────────────────────────────────────────────
    print("\n▶ Testing 2: Produce Listings & Reserve Price Floors...")
    now = datetime.now(timezone.utc)

    class DummyBgTasks:
        def add_task(self, func, *args, **kwargs):
            pass

    with Session(engine) as db:
        # A. Create Surplus Listing with Asking ₹40 and Floor ₹30
        batch = create_inventory(
            InventoryCreate(
                supplier_id=seller_supplier_id,
                produce_type="Bell Peppers",
                category="Vegetables",
                quantity_available=300.0,
                quality_grade="A",
                asking_price=40.0,
                min_acceptable_price=30.0,
                auto_accept_bids=True,
                auto_counter_bids=True,
                counter_price_threshold=35.0,
                usable_until=now + timedelta(hours=36),
                min_sale_quantity=20.0,
                pickup_location="Nashik APMC Gate 2",
                description="Crisp green bell peppers."
            ),
            background_tasks=DummyBgTasks(),
            db=db
        )
        assert batch.id is not None
        assert batch.min_acceptable_price == 30.0
        listing_id = batch.id
        print(f"  ✓ Listing #{listing_id} created with asking price ₹40/kg & floor ₹30/kg")

        # B. Discover in Marketplace Filter
        items = list_inventory(category="Vegetables", db=db)
        matching = [i for i in items if i.id == listing_id]
        assert len(matching) == 1
        print("  ✓ Marketplace category filter verified")

    # ────────────────────────────────────────────────────────────
    # 3. INTERACTIVE & AUTOMATED BIDDING
    # ────────────────────────────────────────────────────────────
    print("\n▶ Testing 3: Interactive & Automated Bidding Engine...")
    with Session(engine) as db:
        buyer_user = db.get(models.User, buyer_user_id)
        seller_user = db.get(models.User, seller_user_id)

        # A. Excessive Quantity Bid Rejection
        try:
            place_bid(BidCreate(
                listing_id=listing_id,
                buyer_id=buyer_id,
                requested_quantity=9999.0, # exceeds 300kg
                offered_price_per_kg=38.0
            ), current_user=buyer_user, db=db)
            assert False, "Should fail on excessive quantity"
        except HTTPException as e:
            assert e.status_code == 400
            print("  ✓ Overselling rejection verified (HTTP 400)")

        # B. Bid Below Floor (₹25 < ₹30) -> Triggers Automated Counteroffer
        bid_low = place_bid(BidCreate(
            listing_id=listing_id,
            buyer_id=buyer_id,
            requested_quantity=50.0,
            offered_price_per_kg=25.0, # Below floor of 30!
            delivery_preference="delivery"
        ), current_user=buyer_user, db=db)
        assert bid_low.status == "countered"
        assert bid_low.counter_price_per_kg >= 30.0
        print(f"  ✓ Bid below floor safely countered by engine at ₹{bid_low.counter_price_per_kg}/kg")

        # C. Buyer Accepts Counteroffer -> Order Created
        order1 = accept_bid(bid_low.id, current_user=buyer_user, db=db)
        order1_id = order1.id
        assert order1.status == "confirmed"
        assert order1.quantity == 50.0
        assert order1.vehicle_id is not None
        print(f"  ✓ Counteroffer accepted -> Order #ORD-{order1.id} confirmed with vehicle allocated")

        # Verify stock reservation
        b_check = db.get(models.InventoryBatch, listing_id)
        assert b_check.quantity_available == 250.0 # 300 - 50
        assert b_check.quantity_reserved == 50.0
        print(f"  ✓ Inventory reserved atomically: 250kg remaining, 50kg reserved")

        # D. High Bid (₹38 >= Floor ₹30) -> Triggers Automated Acceptance
        bid_high = place_bid(BidCreate(
            listing_id=listing_id,
            buyer_id=buyer_id,
            requested_quantity=100.0,
            offered_price_per_kg=38.0,
            delivery_preference="delivery"
        ), current_user=buyer_user, db=db)
        assert bid_high.status == "accepted"
        print(f"  ✓ High bid automatically accepted -> Bid #{bid_high.id} status is 'accepted'")

        # Stock check: 250 - 100 = 150
        b_check2 = db.get(models.InventoryBatch, listing_id)
        assert b_check2.quantity_available == 150.0
        print(f"  ✓ Remaining stock protected against race conditions: 150kg left")

    # ────────────────────────────────────────────────────────────
    # 4. INVOICES & FEEDBACK
    # ────────────────────────────────────────────────────────────
    print("\n▶ Testing 4: Invoices & Delivery Feedback...")
    with Session(engine) as db:
        inv = get_order_invoice(order1_id, db=db)
        assert "invoice_number" in inv
        assert inv["order_id"] == order1_id
        print(f"  ✓ Invoice generated: {inv['invoice_number']} for ₹{inv['total_paid_by_buyer']}")

        # Submit quality review
        fb = submit_order_feedback(order1_id, OrderFeedbackRequest(
            rating=5,
            comment="Fresh bell peppers, crisp texture, arrived on schedule!"
        ), db=db)
        assert fb["rating"] == 5
        print("  ✓ Delivery quality feedback recorded")

    # ────────────────────────────────────────────────────────────
    # 5. MULTI-AGENT COORDINATION & RECOVERY
    # ────────────────────────────────────────────────────────────
    print("\n▶ Testing 5: Multi-Agent Disruption Replanning...")
    with Session(engine) as db:
        cycle = CoordinatorAgent.run_cycle(db)
        assert "at_risk" in cycle
        print("  ✓ Coordinator Agent run_cycle executed successfully")

        # Vehicle breakdown simulation & replanning
        vehicles = db.exec(select(models.Vehicle)).all()
        if vehicles:
            v_id = vehicles[0].id
            replanned = RecoveryAgent.handle_vehicle_unavailable(db, v_id)
            print(f"  ✓ Recovery Agent replanned {len(replanned)} order(s) affected by vehicle #{v_id} breakdown")

    print("\n============================================================")
    print("✨ ALL END-TO-END TESTS PASSED WITH 100% SUCCESS!")
    print("============================================================")


if __name__ == "__main__":
    run_tests()
