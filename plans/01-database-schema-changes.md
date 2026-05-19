# Database Schema Changes for Seat Classes

## Overview
Transform the current single-seat-count model into a multi-class seating system with Economy, Business, and Galaxium classes. All flights will support all three classes with different pricing and seat allocations.

## Current Schema Analysis

### Current Flight Model
```python
class Flight(Base):
    __tablename__ = 'flights'
    flight_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    origin = Column(String, nullable=False)
    destination = Column(String, nullable=False)
    departure_time = Column(String, nullable=False)
    arrival_time = Column(String, nullable=False)
    price = Column(Integer, nullable=False)  # Single price
    seats_available = Column(Integer, nullable=False)  # Single seat count
```

### Current Booking Model
```python
class Booking(Base):
    __tablename__ = 'bookings'
    booking_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey('users.user_id'), nullable=False)
    flight_id = Column(Integer, ForeignKey('flights.flight_id'), nullable=False)
    status = Column(String, nullable=False)
    booking_time = Column(String, nullable=False)
    # Missing: seat_class field
```

## Proposed Schema Changes

### Option 1: Denormalized Approach (Recommended)
Store all seat class information directly in the Flight table.

**Advantages:**
- Simpler queries
- Better performance for listing flights
- Easier to maintain consistency
- Matches current architecture pattern

**Flight Model Changes:**
```python
class Flight(Base):
    __tablename__ = 'flights'
    flight_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    origin = Column(String, nullable=False)
    destination = Column(String, nullable=False)
    departure_time = Column(String, nullable=False)
    arrival_time = Column(String, nullable=False)
    
    # Remove single price/seats
    # price = Column(Integer, nullable=False)  # DEPRECATED
    # seats_available = Column(Integer, nullable=False)  # DEPRECATED
    
    # Economy class
    economy_price = Column(Integer, nullable=False)
    economy_seats_available = Column(Integer, nullable=False)
    economy_seats_total = Column(Integer, nullable=False)
    
    # Business class
    business_price = Column(Integer, nullable=False)
    business_seats_available = Column(Integer, nullable=False)
    business_seats_total = Column(Integer, nullable=False)
    
    # Galaxium class
    galaxium_price = Column(Integer, nullable=False)
    galaxium_seats_available = Column(Integer, nullable=False)
    galaxium_seats_total = Column(Integer, nullable=False)
```

**Booking Model Changes:**
```python
class Booking(Base):
    __tablename__ = 'bookings'
    booking_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey('users.user_id'), nullable=False)
    flight_id = Column(Integer, ForeignKey('flights.flight_id'), nullable=False)
    seat_class = Column(String, nullable=False)  # NEW: 'economy', 'business', 'galaxium'
    status = Column(String, nullable=False)
    booking_time = Column(String, nullable=False)
```

### Option 2: Normalized Approach (Alternative)
Create a separate SeatClass table with a one-to-many relationship.

**Advantages:**
- More flexible for future class additions
- Cleaner data model
- Easier to add class-specific attributes

**Disadvantages:**
- More complex queries (requires joins)
- Slower performance for flight listings
- More complex booking logic

**Not recommended** for this use case since we have a fixed set of three classes.

## Migration Strategy

### Step 1: Add New Columns
Add new columns to Flight table while keeping old ones for backward compatibility:
```sql
ALTER TABLE flights ADD COLUMN economy_price INTEGER;
ALTER TABLE flights ADD COLUMN economy_seats_available INTEGER;
ALTER TABLE flights ADD COLUMN economy_seats_total INTEGER;
ALTER TABLE flights ADD COLUMN business_price INTEGER;
ALTER TABLE flights ADD COLUMN business_seats_available INTEGER;
ALTER TABLE flights ADD COLUMN business_seats_total INTEGER;
ALTER TABLE flights ADD COLUMN galaxium_price INTEGER;
ALTER TABLE flights ADD COLUMN galaxium_seats_available INTEGER;
ALTER TABLE flights ADD COLUMN galaxium_seats_total INTEGER;
```

### Step 2: Migrate Existing Data
Convert existing flights to use the new schema:
```python
# For each existing flight:
# - economy_price = current price (base)
# - business_price = current price * 1.5
# - galaxium_price = current price * 2.5
# - Distribute seats: 60% economy, 30% business, 10% galaxium
```

### Step 3: Add seat_class to Bookings
```sql
ALTER TABLE bookings ADD COLUMN seat_class VARCHAR(20) DEFAULT 'economy';
```

### Step 4: Update Existing Bookings
Set all existing bookings to 'economy' class as default.

### Step 5: Remove Deprecated Columns (Future)
After confirming the system works, remove old columns in a future release:
```sql
ALTER TABLE flights DROP COLUMN price;
ALTER TABLE flights DROP COLUMN seats_available;
```

## Pricing Strategy

Based on user requirements:
- **Economy**: Base price (1.0x multiplier)
- **Business**: Base price × 1.5
- **Galaxium**: Base price × 2.5

Example for Earth → Mars flight (base: 1,000,000):
- Economy: 1,000,000
- Business: 1,500,000
- Galaxium: 2,500,000

## Seat Allocation Strategy

Recommended distribution per flight:
- **Economy**: 60% of total seats (majority of passengers)
- **Business**: 30% of total seats (premium travelers)
- **Galaxium**: 10% of total seats (luxury/exclusive)

Example for a flight with 10 total seats:
- Economy: 6 seats
- Business: 3 seats
- Galaxium: 1 seat

## Database Constraints

Add constraints to ensure data integrity:
```python
# In models.py, add validation
from sqlalchemy import CheckConstraint

class Flight(Base):
    # ... columns ...
    
    __table_args__ = (
        CheckConstraint('economy_seats_available >= 0', name='check_economy_seats_positive'),
        CheckConstraint('business_seats_available >= 0', name='check_business_seats_positive'),
        CheckConstraint('galaxium_seats_available >= 0', name='check_galaxium_seats_positive'),
        CheckConstraint('economy_seats_available <= economy_seats_total', name='check_economy_seats_valid'),
        CheckConstraint('business_seats_available <= business_seats_total', name='check_business_seats_valid'),
        CheckConstraint('galaxium_seats_available <= galaxium_seats_total', name='check_galaxium_seats_valid'),
    )
```

## Files to Modify

1. **`booking_system_backend/models.py`** - Update Flight and Booking models
2. **`booking_system_backend/seed.py`** - Update seed data generation
3. **`booking_system_backend/db.py`** - No changes needed (uses SQLAlchemy metadata)

## Testing Considerations

1. Test migration script with existing data
2. Verify seat availability calculations per class
3. Test booking flow with different seat classes
4. Verify price calculations are correct
5. Test edge cases (all seats booked in one class, etc.)

## Rollback Plan

If issues arise:
1. Keep old columns during initial deployment
2. Add feature flag to switch between old/new schema
3. Can revert by using old columns and ignoring new ones
4. Existing bookings remain valid with default 'economy' class