"""
Automated Test Suite for MandiPulse AI Agentic Bidding & Allocation Engine
"""

from backend.database import engine
from sqlmodel import Session, select
from backend.models import InventoryBatch, Supplier, Buyer, Order, BidAuditLog, Bid
from backend.allocation import AutonomousAllocationEngine
from datetime import datetime, timezone, timedelta

def run_tests():
    print("=" * 65)
    print("TEST SUITE: MANDIPULSE AI AGENTIC NEGOTIATION & ALLOCATION ENGINE")
    print("=" * 65)

    with Session(engine) as session:
        # Step 1: Farmer/Seller creates surplus listing (100kg Tomatoes, floor 20, asking 25, expiry 4h)
        sup = session.exec(select(Supplier)).first()
        batch = InventoryBatch(
            supplier_id=sup.id,
            produce_type="Fresh Nashik Red Tomatoes",
            category="Vegetables",
            quantity_available=100.0,
            quality_grade="A",
            asking_price=25.0,
            min_acceptable_price=20.0,
            usable_until=datetime.now(timezone.utc) + timedelta(hours=4),
            pickup_location="Nashik Mandi Yard 4",
            status="available",
        )
        session.add(batch)
        session.commit()
        session.refresh(batch)
        print(f"\n[Step 1] Created Listing #{batch.id}: 100kg {batch.produce_type}")
        print(f"         Asking: Rs {batch.asking_price}/kg | Floor Reserve: Rs {batch.min_acceptable_price}/kg | Expiry: 4.0h left")

        # Step 2: Three competing buyers
        buyers = session.exec(select(Buyer)).all()
        buyer_a = buyers[0]
        buyer_b = buyers[1]
        buyer_c = buyers[2] if len(buyers) > 2 else buyers[0]

        competing = [
            {"buyer_id": buyer_a.id, "requested_quantity": 60.0, "max_price_per_kg": 25.0, "target_price_per_kg": 22.0},
            {"buyer_id": buyer_b.id, "requested_quantity": 40.0, "max_price_per_kg": 23.0, "target_price_per_kg": 21.0},
            {"buyer_id": buyer_c.id, "requested_quantity": 30.0, "max_price_per_kg": 18.0, "target_price_per_kg": 17.0},
        ]

        print(f"\n[Step 2] Deployed 3 Autonomous AI Buying Agents:")
        print(f"         Agent 1 ({buyer_a.name}): 60kg, Max Rs 25/kg")
        print(f"         Agent 2 ({buyer_b.name}): 40kg, Max Rs 23/kg")
        print(f"         Agent 3 ({buyer_c.name}): 30kg, Max Rs 18/kg (Below Rs 20 floor)")

        # Step 3: Run Allocation
        print(f"\n[Step 3] Running Autonomous Allocation Engine with Freshness-Aware Urgency...")
        result = AutonomousAllocationEngine.run_competing_allocation(
            db=session,
            listing_id=batch.id,
            competing_buyers=competing,
        )

        deal_closed = result["deal_closed"]
        total_alloc = result["total_allocated"]
        tot_avail = result["total_available"]
        rem_stock = result["remaining_stock"]
        print(f"         Deal Closed: {deal_closed}")
        print(f"         Total Allocated: {total_alloc}kg / {tot_avail}kg")
        print(f"         Remaining Stock: {rem_stock}kg")

        print(f"\n[Step 4] Allocations Breakdown:")
        for w in result["winning_allocations"]:
            b_name = w["buyer_name"]
            a_qty = w["allocated_quantity"]
            a_price = w["agreed_price"]
            o_id = w["order_id"]
            is_part = w["is_partial"]
            print(f"         * {b_name}: {a_qty}kg @ Rs {a_price}/kg (Order #{o_id}, Partial={is_part})")

        # Step 5: Guardrail Assertions
        assert deal_closed is True, "Deal must close for valid buyers"
        assert total_alloc == 100.0, "Exact 100kg surplus must be allocated without over/underselling"
        assert rem_stock == 0.0, "Stock must be fully depleted"
        assert len(result["winning_allocations"]) == 2, "Buyer A and Buyer B must win"

        # Verification: All agreed prices >= floor (Rs 20)
        for w in result["winning_allocations"]:
            assert w["agreed_price"] >= 20.0, "Must never sell below seller floor price!"

        # Step 6: Verify in Database
        session.refresh(batch)
        assert batch.quantity_available == 0.0, "DB batch stock must be 0"
        assert batch.status == "sold", "DB batch status must be sold"

        orders = session.exec(select(Order).where(Order.batch_id == batch.id)).all()
        assert len(orders) == 2, "Exactly 2 confirmed orders must exist in DB"
        print(f"\n[Step 5] Database Persistence Verification:")
        print(f"         Listing status: {batch.status} (Stock: {batch.quantity_available}kg)")
        print(f"         Confirmed orders in DB: {len(orders)}")
        for o in orders:
            print(f"           - Order #{o.id}: {o.quantity}kg @ Rs {o.agreed_price}/kg -> Vehicle #{o.vehicle_id}")

        print(f"\n[Step 6] Audit Trail Transparency:")
        timeline = result["timeline"]
        print(f"         Total round events recorded: {len(timeline)}")
        for t in timeline[:4]:
            action = t.get("action")
            actor = t.get("actor", t.get("buyer"))
            msg = t.get("message")
            print(f"           * [{action}] {actor}: {msg}")

    print("\n" + "=" * 65)
    print("ALL SCENARIOS VERIFIED 100% WITH HARD GUARDRAILS!")
    print("=" * 65)

if __name__ == "__main__":
    run_tests()
