"""
Dedicated Phase 5 Automated Bidding Scenarios Test Suite
Validates Scenarios A, B, C, D, E, F as specified in the test requirements.
"""

from datetime import datetime, timedelta, timezone
from sqlmodel import Session, select
from fastapi import HTTPException

from backend.database import engine
from backend import models
from backend.main import (
    signup, place_bid, accept_bid, withdraw_bid, create_inventory,
    SignupRequest, InventoryCreate, BidCreate
)


class DummyBgTasks:
    def add_task(self, func, *args, **kwargs):
        pass


def test_scenario_a(db, seller_supplier_id, buyer_user, buyer_id):
    print("\n--- Running Scenario A: Valid Bid Evaluation (₹25/kg listing, ₹20 floor, ₹23 bid) ---")
    now = datetime.now(timezone.utc)
    # Seller lists tomatoes at ₹25/kg, min floor ₹20/kg, auto_accept_bids=False (requires approval)
    batch = create_inventory(
        InventoryCreate(
            supplier_id=seller_supplier_id,
            produce_type="Scenario A Tomatoes",
            category="Vegetables",
            quantity_available=500.0,
            quality_grade="A",
            asking_price=25.0,
            min_acceptable_price=20.0,
            auto_accept_bids=False,
            auto_counter_bids=False,
            usable_until=now + timedelta(hours=48),
            min_sale_quantity=10.0,
        ),
        background_tasks=DummyBgTasks(),
        db=db
    )

    # Buyer bids ₹23/kg
    bid = place_bid(
        BidCreate(
            listing_id=batch.id,
            buyer_id=buyer_id,
            requested_quantity=100.0,
            offered_price_per_kg=23.0,
        ),
        current_user=buyer_user,
        db=db
    )

    assert bid.status == "pending"
    assert bid.ai_recommendation == "accept"
    assert "₹20.00/kg" in bid.ai_reasoning or "reserve floor" in bid.ai_reasoning
    print(f"  ✓ Scenario A passed: Bid #{bid.id} evaluated as ACCEPT (Confidence: {int(bid.ai_confidence*100)}%). Awaiting seller approval.")
    return batch.id


def test_scenario_b(db, seller_supplier_id, buyer_user, buyer_id, listing_id):
    print("\n--- Running Scenario B: Bid Below Floor (₹18 < ₹20 floor) Must Not Auto-Accept ---")
    # Buyer bids ₹18/kg
    bid = place_bid(
        BidCreate(
            listing_id=listing_id,
            buyer_id=buyer_id,
            requested_quantity=50.0,
            offered_price_per_kg=18.0,
        ),
        current_user=buyer_user,
        db=db
    )

    # Must NEVER be accepted!
    assert bid.status != "accepted", "CRITICAL ERROR: Bid below floor was accepted!"
    assert bid.ai_recommendation in ("counter", "reject")
    print(f"  ✓ Scenario B passed: Bid #{bid.id} offering ₹18/kg below floor ₹20/kg was NOT accepted (Status: {bid.status}).")


def test_scenario_c(db, seller_supplier_id, buyer_user, buyer_id, listing_id):
    print("\n--- Running Scenario C: Bid Requesting More Stock Than Available Must Be Rejected ---")
    try:
        place_bid(
            BidCreate(
                listing_id=listing_id,
                buyer_id=buyer_id,
                requested_quantity=99999.0, # Available is ~500kg
                offered_price_per_kg=24.0,
            ),
            current_user=buyer_user,
            db=db
        )
        assert False, "Should have thrown HTTPException 400 for excessive quantity"
    except HTTPException as e:
        assert e.status_code == 400
        assert "exceeds" in e.detail.lower()
        print(f"  ✓ Scenario C passed: Excessive quantity rejected with HTTP 400 ({e.detail}).")


def test_scenario_d(db, seller_supplier_id, buyer_user, buyer_id):
    print("\n--- Running Scenario D: Simultaneous Bids Must Not Oversell Stock ---")
    now = datetime.now(timezone.utc)
    batch = create_inventory(
        InventoryCreate(
            supplier_id=seller_supplier_id,
            produce_type="Scenario D Finite Inventory",
            category="Vegetables",
            quantity_available=100.0, # Exactly 100kg
            quality_grade="A",
            asking_price=30.0,
            min_acceptable_price=25.0,
            auto_accept_bids=False,
            auto_counter_bids=False,
            usable_until=now + timedelta(hours=48),
            min_sale_quantity=10.0,
        ),
        background_tasks=DummyBgTasks(),
        db=db
    )

    # Buyer 1 bids 70kg and seller accepts it
    bid1 = place_bid(
        BidCreate(
            listing_id=batch.id,
            buyer_id=buyer_id,
            requested_quantity=70.0,
            offered_price_per_kg=28.0,
        ),
        current_user=buyer_user,
        db=db
    )
    order1 = accept_bid(bid1.id, current_user=buyer_user, db=db)
    assert order1.quantity == 70.0

    # Remaining stock is now 30kg. Buyer 2 tries to bid 50kg
    try:
        place_bid(
            BidCreate(
                listing_id=batch.id,
                buyer_id=buyer_id,
                requested_quantity=50.0, # 50kg > 30kg available
                offered_price_per_kg=28.0,
            ),
            current_user=buyer_user,
            db=db
        )
        assert False, "Should have rejected bid exceeding remaining stock of 30kg"
    except HTTPException as e:
        assert e.status_code == 400
        assert "exceeds" in e.detail.lower()
        print(f"  ✓ Scenario D passed: Second bid for 50kg rejected because only 30kg remained in inventory.")


def test_scenario_e(db, seller_supplier_id, buyer_user, buyer_id):
    print("\n--- Running Scenario E: Buyer Withdraws Bid ---")
    now = datetime.now(timezone.utc)
    batch = create_inventory(
        InventoryCreate(
            supplier_id=seller_supplier_id,
            produce_type="Scenario E Lot",
            category="Vegetables",
            quantity_available=200.0,
            quality_grade="B",
            asking_price=20.0,
            min_acceptable_price=16.0,
            usable_until=now + timedelta(hours=48),
        ),
        background_tasks=DummyBgTasks(),
        db=db
    )

    bid = place_bid(
        BidCreate(
            listing_id=batch.id,
            buyer_id=buyer_id,
            requested_quantity=50.0,
            offered_price_per_kg=18.0,
        ),
        current_user=buyer_user,
        db=db
    )
    assert bid.status == "pending"

    # Buyer withdraws bid
    withdrawn = withdraw_bid(bid.id, current_user=buyer_user, db=db)
    assert withdrawn.status == "withdrawn"

    # Verify cannot accept withdrawn bid
    try:
        accept_bid(bid.id, current_user=buyer_user, db=db)
        assert False, "Should not be able to accept withdrawn bid"
    except HTTPException as e:
        assert e.status_code == 400
        print(f"  ✓ Scenario E passed: Bid successfully withdrawn and prevented from acceptance.")


def test_scenario_f(db, seller_supplier_id, buyer_user, buyer_id):
    print("\n--- Running Scenario F: Automated Acceptance Within Approved Price Range ---")
    now = datetime.now(timezone.utc)
    # Seller configures auto_accept_bids=True, asking ₹25/kg, floor ₹20/kg
    batch = create_inventory(
        InventoryCreate(
            supplier_id=seller_supplier_id,
            produce_type="Scenario F Auto-Accept Lot",
            category="Vegetables",
            quantity_available=300.0,
            quality_grade="A",
            asking_price=25.0,
            min_acceptable_price=20.0,
            auto_accept_bids=True, # Auto-accept enabled
            auto_counter_bids=True,
            usable_until=now + timedelta(hours=48),
            min_sale_quantity=20.0,
        ),
        background_tasks=DummyBgTasks(),
        db=db
    )

    # 1. Eligible bid: ₹23/kg (&ge; floor ₹20/kg, 92% of asking)
    bid_eligible = place_bid(
        BidCreate(
            listing_id=batch.id,
            buyer_id=buyer_id,
            requested_quantity=60.0,
            offered_price_per_kg=23.0,
            delivery_preference="delivery",
        ),
        current_user=buyer_user,
        db=db
    )
    assert bid_eligible.status == "accepted", f"Expected accepted, got {bid_eligible.status}"
    assert bid_eligible.order_id is not None
    order = db.get(models.Order, bid_eligible.order_id)
    assert order is not None
    assert order.status == "confirmed"
    assert order.quantity == 60.0
    print(f"  ✓ Eligible bid #{bid_eligible.id} (₹23/kg) was automatically accepted and created Order #ORD-{order.id}.")

    # 2. Ineligible bid below floor: ₹18/kg (&lt; floor ₹20/kg)
    bid_ineligible = place_bid(
        BidCreate(
            listing_id=batch.id,
            buyer_id=buyer_id,
            requested_quantity=40.0,
            offered_price_per_kg=18.0,
            delivery_preference="delivery",
        ),
        current_user=buyer_user,
        db=db
    )
    assert bid_ineligible.status != "accepted", "Ineligible bid below floor was wrongly accepted!"
    assert bid_ineligible.status == "countered" # Auto-counter triggered within floor
    assert bid_ineligible.counter_price_per_kg >= 20.0
    print(f"  ✓ Ineligible bid #{bid_ineligible.id} (₹18/kg) was rejected from auto-acceptance and countered at ₹{bid_ineligible.counter_price_per_kg}/kg.")


def main():
    print("============================================================")
    print("🎯 MANDIPULSE AI — PHASE 5 AUTOMATED BIDDING SCENARIOS")
    print("============================================================")

    ts = int(datetime.now().timestamp())
    with Session(engine) as db:
        # Create seller and buyer accounts
        s_res = signup(SignupRequest(
            name="Scenario Testing Farm",
            email=f"scenario_seller_{ts}@mandipulse.com",
            password="Password123!",
            role="seller",
            location="Nashik, MH"
        ), db=db)
        seller_supplier_id = s_res["user"]["supplier_id"]

        b_res = signup(SignupRequest(
            name="Scenario Testing Buyer",
            email=f"scenario_buyer_{ts}@mandipulse.com",
            password="Password123!",
            role="buyer",
            location="Mumbai, MH"
        ), db=db)
        buyer_id = b_res["user"]["buyer_id"]
        buyer_user = db.get(models.User, b_res["user"]["id"])

        # Execute Scenarios A through F
        listing_id = test_scenario_a(db, seller_supplier_id, buyer_user, buyer_id)
        test_scenario_b(db, seller_supplier_id, buyer_user, buyer_id, listing_id)
        test_scenario_c(db, seller_supplier_id, buyer_user, buyer_id, listing_id)
        test_scenario_d(db, seller_supplier_id, buyer_user, buyer_id)
        test_scenario_e(db, seller_supplier_id, buyer_user, buyer_id)
        test_scenario_f(db, seller_supplier_id, buyer_user, buyer_id)
        test_naive_datetime_inventory_creation(db, seller_supplier_id)


def test_naive_datetime_inventory_creation(db, seller_supplier_id):
    print("\n--- Running Test: Naive Datetime & HTML Form Input Batch Creation ---")
    naive_usable_until = datetime(2026, 12, 1, 14, 30, 0)
    assert naive_usable_until.tzinfo is None, "Test precondition: datetime must be naive"

    batch = create_inventory(
        InventoryCreate(
            supplier_id=seller_supplier_id,
            produce_type="HTML Form Input Spinach",
            category="Vegetables",
            quantity_available=150.0,
            quality_grade="A",
            asking_price=30.0,
            usable_until=naive_usable_until,
            min_sale_quantity=5.0,
        ),
        background_tasks=DummyBgTasks(),
        db=db
    )

    assert batch.id is not None
    assert batch.usable_until.tzinfo is not None
    assert batch.usable_until.tzinfo == timezone.utc
    print(f"  ✓ Batch #{batch.id} created successfully with naive datetime input! Converted to UTC: {batch.usable_until.isoformat()}")

    print("\n============================================================")
    print("🏆 ALL PHASE 5 BIDDING SCENARIOS (A-F) PASSED 100%!")
    print("============================================================")


if __name__ == "__main__":
    main()
