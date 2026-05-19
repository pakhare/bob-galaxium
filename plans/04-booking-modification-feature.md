# Booking Modification Feature - Implementation Plan

## Overview
Enable users to modify existing bookings by upgrading/downgrading seat classes or changing to different flights. This plan covers MVP implementation with seat class changes and same-route flight changes.

---

## Architecture Analysis

### Current System Flow
1. User books flight → [`book_flight()`](booking_system_backend/services/booking.py:7) creates booking
2. Booking stored with `seat_class`, `status`, `flight_id`
3. Flight seat count decremented for specific class
4. User can only cancel → [`cancel_booking()`](booking_system_backend/services/booking.py:85) restores seat

### Modification Requirements
- Must validate seat availability before modification
- Must handle seat count adjustments (restore old, decrement new)
- Must calculate price differences
- Must preserve booking history
- Must prevent race conditions

---

## Phase 1: Database Schema Changes

### Option A: Add Modification Tracking (Recommended)
Add optional fields to [`Booking`](booking_system_backend/models.py:48) model:

```python
class Booking(Base):
    __tablename__ = 'bookings'
    booking_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey('users.user_id'), nullable=False)
    flight_id = Column(Integer, ForeignKey('flights.flight_id'), nullable=False)
    seat_class = Column(String, nullable=False, default='economy')
    status = Column(String, nullable=False)
    booking_time = Column(String, nullable=False)
    
    # NEW: Modification tracking
    modified_at = Column(String, nullable=True)  # ISO timestamp of last modification
    modification_count = Column(Integer, default=0)  # Number of times modified
    original_flight_id = Column(Integer, nullable=True)  # Track if flight changed
    original_seat_class = Column(String, nullable=True)  # Track if class changed
```

**Migration Strategy:**
- Add columns with nullable=True for backward compatibility
- Existing bookings will have NULL values (never modified)
- New modifications will populate these fields

### Option B: Separate ModificationHistory Table (Future Enhancement)
For detailed audit trail, create separate table:

```python
class ModificationHistory(Base):
    __tablename__ = 'modification_history'
    modification_id = Column(Integer, primary_key=True, autoincrement=True)
    booking_id = Column(Integer, ForeignKey('bookings.booking_id'), nullable=False)
    modification_type = Column(String, nullable=False)  # 'seat_class', 'flight'
    old_value = Column(String, nullable=False)
    new_value = Column(String, nullable=False)
    modified_at = Column(String, nullable=False)
    price_difference = Column(Integer, nullable=False)  # Can be negative (refund)
```

**Decision:** Start with Option A (simpler), add Option B in Phase 2 if needed.

---

## Phase 2: Backend Implementation

### 2.1 Service Layer - `modify_booking()`

Create new function in [`booking_system_backend/services/booking.py`](booking_system_backend/services/booking.py:1):

```python
def modify_booking(
    db: Session,
    booking_id: int,
    new_seat_class: str = None,
    new_flight_id: int = None
) -> BookingOut | ErrorResponse:
    """
    Modify an existing booking by changing seat class or flight.
    
    Args:
        db: Database session
        booking_id: ID of booking to modify
        new_seat_class: New seat class (optional, if changing class)
        new_flight_id: New flight ID (optional, if changing flight)
    
    Returns:
        Updated BookingOut or ErrorResponse
    
    Business Rules:
        - Can only modify bookings with status='booked'
        - Must provide at least one modification (seat_class or flight_id)
        - New seat class must have availability
        - New flight must exist and have seats available
        - If changing flight, must be same origin/destination (MVP)
    """
    
    # 1. Validate booking exists and is modifiable
    booking = db.query(Booking).filter(Booking.booking_id == booking_id).first()
    if not booking:
        return ErrorResponse(
            error="Booking not found",
            error_code="BOOKING_NOT_FOUND",
            details=f"Booking {booking_id} does not exist"
        )
    
    if booking.status != "booked":
        return ErrorResponse(
            error="Cannot modify booking",
            error_code="BOOKING_NOT_MODIFIABLE",
            details=f"Only active bookings can be modified. Current status: {booking.status}"
        )
    
    # 2. Validate at least one modification provided
    if not new_seat_class and not new_flight_id:
        return ErrorResponse(
            error="No modifications specified",
            error_code="NO_MODIFICATIONS",
            details="Must provide new_seat_class or new_flight_id"
        )
    
    # 3. Get current flight
    current_flight = db.query(Flight).filter(Flight.flight_id == booking.flight_id).first()
    if not current_flight:
        return ErrorResponse(
            error="Current flight not found",
            error_code="FLIGHT_NOT_FOUND",
            details=f"Flight {booking.flight_id} no longer exists"
        )
    
    # 4. Handle seat class change on same flight
    if new_seat_class and not new_flight_id:
        return _modify_seat_class(db, booking, current_flight, new_seat_class)
    
    # 5. Handle flight change (with optional seat class change)
    if new_flight_id:
        return _modify_flight(db, booking, current_flight, new_flight_id, new_seat_class)


def _modify_seat_class(
    db: Session,
    booking: Booking,
    flight: Flight,
    new_seat_class: str
) -> BookingOut | ErrorResponse:
    """Helper: Modify seat class on same flight"""
    
    # Validate seat class
    valid_classes = ['economy', 'business', 'galaxium']
    new_seat_class = new_seat_class.lower()
    if new_seat_class not in valid_classes:
        return ErrorResponse(
            error="Invalid seat class",
            error_code="INVALID_SEAT_CLASS",
            details=f"Must be one of {valid_classes}"
        )
    
    # Check if already in this class
    if booking.seat_class == new_seat_class:
        return ErrorResponse(
            error="Already in this class",
            error_code="NO_CHANGE_NEEDED",
            details=f"Booking already in {new_seat_class} class"
        )
    
    # Check new class availability
    new_seats_attr = f"{new_seat_class}_seats_available"
    new_seats_available = getattr(flight, new_seats_attr)
    
    if new_seats_available < 1:
        return ErrorResponse(
            error=f"No {new_seat_class} seats available",
            error_code="SEAT_CLASS_UNAVAILABLE",
            details=f"{new_seat_class.capitalize()} class is fully booked"
        )
    
    # Restore seat to old class
    old_seats_attr = f"{booking.seat_class}_seats_available"
    old_seats = getattr(flight, old_seats_attr)
    setattr(flight, old_seats_attr, old_seats + 1)
    
    # Take seat from new class
    setattr(flight, new_seats_attr, new_seats_available - 1)
    
    # Update deprecated field
    flight.seats_available = (
        flight.economy_seats_available +
        flight.business_seats_available +
        flight.galaxium_seats_available
    )
    
    # Update booking
    if not booking.original_seat_class:
        booking.original_seat_class = booking.seat_class
    booking.seat_class = new_seat_class
    booking.modified_at = datetime.utcnow().isoformat()
    booking.modification_count = (booking.modification_count or 0) + 1
    
    db.commit()
    db.refresh(booking)
    return BookingOut.model_validate(booking)


def _modify_flight(
    db: Session,
    booking: Booking,
    old_flight: Flight,
    new_flight_id: int,
    new_seat_class: str = None
) -> BookingOut | ErrorResponse:
    """Helper: Modify to different flight"""
    
    # Get new flight
    new_flight = db.query(Flight).filter(Flight.flight_id == new_flight_id).first()
    if not new_flight:
        return ErrorResponse(
            error="New flight not found",
            error_code="FLIGHT_NOT_FOUND",
            details=f"Flight {new_flight_id} does not exist"
        )
    
    # MVP: Validate same route
    if (old_flight.origin != new_flight.origin or 
        old_flight.destination != new_flight.destination):
        return ErrorResponse(
            error="Different route not allowed",
            error_code="ROUTE_MISMATCH",
            details="Can only change to flights with same origin/destination in MVP"
        )
    
    # Determine target seat class
    target_class = new_seat_class.lower() if new_seat_class else booking.seat_class
    
    # Validate target class
    valid_classes = ['economy', 'business', 'galaxium']
    if target_class not in valid_classes:
        return ErrorResponse(
            error="Invalid seat class",
            error_code="INVALID_SEAT_CLASS",
            details=f"Must be one of {valid_classes}"
        )
    
    # Check new flight availability
    new_seats_attr = f"{target_class}_seats_available"
    new_seats_available = getattr(new_flight, new_seats_attr)
    
    if new_seats_available < 1:
        return ErrorResponse(
            error=f"No {target_class} seats available on new flight",
            error_code="SEAT_CLASS_UNAVAILABLE",
            details=f"{target_class.capitalize()} class fully booked on flight {new_flight_id}"
        )
    
    # Restore seat to old flight
    old_seats_attr = f"{booking.seat_class}_seats_available"
    old_seats = getattr(old_flight, old_seats_attr)
    setattr(old_flight, old_seats_attr, old_seats + 1)
    old_flight.seats_available = (
        old_flight.economy_seats_available +
        old_flight.business_seats_available +
        old_flight.galaxium_seats_available
    )
    
    # Take seat from new flight
    setattr(new_flight, new_seats_attr, new_seats_available - 1)
    new_flight.seats_available = (
        new_flight.economy_seats_available +
        new_flight.business_seats_available +
        new_flight.galaxium_seats_available
    )
    
    # Update booking
    if not booking.original_flight_id:
        booking.original_flight_id = booking.flight_id
    if not booking.original_seat_class:
        booking.original_seat_class = booking.seat_class
    
    booking.flight_id = new_flight_id
    booking.seat_class = target_class
    booking.modified_at = datetime.utcnow().isoformat()
    booking.modification_count = (booking.modification_count or 0) + 1
    
    db.commit()
    db.refresh(booking)
    return BookingOut.model_validate(booking)
```

### 2.2 API Endpoint

Add to [`booking_system_backend/server.py`](booking_system_backend/server.py:1):

```python
class ModifyBookingRequest(BaseModel):
    booking_id: int
    new_seat_class: Optional[str] = None
    new_flight_id: Optional[int] = None

@app.post("/modify", response_model=BookingOut | ErrorResponse)
async def modify_booking_endpoint(request: ModifyBookingRequest):
    """Modify an existing booking (seat class or flight)"""
    db = SessionLocal()
    try:
        result = modify_booking(
            db,
            booking_id=request.booking_id,
            new_seat_class=request.new_seat_class,
            new_flight_id=request.new_flight_id
        )
        return result
    finally:
        db.close()

# Also add MCP tool wrapper
@mcp.tool()
def modify_booking_tool(
    booking_id: int,
    new_seat_class: str = None,
    new_flight_id: int = None
) -> BookingOut | ErrorResponse:
    """Modify an existing booking by changing seat class or flight"""
    db = SessionLocal()
    try:
        return modify_booking(db, booking_id, new_seat_class, new_flight_id)
    finally:
        db.close()
```

### 2.3 Schema Updates

Add to [`booking_system_backend/schemas.py`](booking_system_backend/schemas.py:1):

```python
class ModifyBookingRequest(BaseModel):
    booking_id: int
    new_seat_class: Optional[str] = None
    new_flight_id: Optional[int] = None
    
    @field_validator('new_seat_class')
    @classmethod
    def validate_seat_class(cls, v):
        if v is not None:
            valid_classes = ['economy', 'business', 'galaxium']
            if v.lower() not in valid_classes:
                raise ValueError(f'seat_class must be one of {valid_classes}')
            return v.lower()
        return v

class BookingOut(BaseModel):
    booking_id: int
    user_id: int
    flight_id: int
    seat_class: str
    status: str
    booking_time: str
    
    # NEW: Modification tracking
    modified_at: Optional[str] = None
    modification_count: Optional[int] = 0
    original_flight_id: Optional[int] = None
    original_seat_class: Optional[str] = None

    class Config:
        from_attributes = True

class ModificationInfo(BaseModel):
    """Price and availability info for modification options"""
    can_modify: bool
    available_classes: dict[str, bool]  # class -> available
    price_differences: dict[str, int]  # class -> price diff (negative = refund)
    alternative_flights: list[FlightOut]  # Same route flights
```

---

## Phase 3: Frontend Implementation

### 3.1 Types Update

Add to [`booking_system_frontend/src/types/index.ts`](booking_system_frontend/src/types/index.ts:1):

```typescript
export interface Booking {
  booking_id: number;
  user_id: number;
  flight_id: number;
  seat_class: string;
  status: string;
  booking_time: string;
  // NEW: Modification tracking
  modified_at?: string;
  modification_count?: number;
  original_flight_id?: number;
  original_seat_class?: string;
}

export interface ModifyBookingRequest {
  booking_id: number;
  new_seat_class?: string;
  new_flight_id?: number;
}

export interface ModificationOption {
  type: 'seat_class' | 'flight';
  label: string;
  available: boolean;
  priceDifference: number;
  details: string;
}
```

### 3.2 API Integration

Add to [`booking_system_frontend/src/services/api.ts`](booking_system_frontend/src/services/api.ts:1):

```typescript
/**
 * Modify an existing booking
 */
export const modifyBooking = async (
  data: ModifyBookingRequest
): Promise<Booking | ErrorResponse> => {
  const response = await api.post<Booking | ErrorResponse>('/modify', data);
  return response.data;
};

/**
 * Get modification options for a booking
 */
export const getModificationOptions = async (
  bookingId: number,
  flightId: number
): Promise<{
  currentFlight: Flight;
  availableClasses: Record<string, boolean>;
  priceDifferences: Record<string, number>;
  alternativeFlights: Flight[];
}> => {
  // This would call a new backend endpoint or compute client-side
  const [currentFlight, allFlights] = await Promise.all([
    getFlights().then(flights => flights.find(f => f.flight_id === flightId)),
    getFlights()
  ]);
  
  if (!currentFlight) {
    throw new Error('Flight not found');
  }
  
  // Calculate available classes
  const availableClasses = {
    economy: currentFlight.economy.seats_available > 0,
    business: currentFlight.business.seats_available > 0,
    galaxium: currentFlight.galaxium.seats_available > 0,
  };
  
  // Calculate price differences (relative to current booking)
  const priceDifferences = {
    economy: currentFlight.economy.price,
    business: currentFlight.business.price,
    galaxium: currentFlight.galaxium.price,
  };
  
  // Find alternative flights (same route)
  const alternativeFlights = allFlights.filter(
    f => f.flight_id !== flightId &&
         f.origin === currentFlight.origin &&
         f.destination === currentFlight.destination
  );
  
  return {
    currentFlight,
    availableClasses,
    priceDifferences,
    alternativeFlights,
  };
};
```

### 3.3 ModifyBookingModal Component

Create new file `booking_system_frontend/src/components/bookings/ModifyBookingModal.tsx`:

```typescript
import { useState, useEffect } from 'react';
import type { Booking, Flight } from '../../types';
import { Modal, Button, LoadingSpinner } from '../common';
import { SeatClassSelector } from './SeatClassSelector';
import { modifyBooking, getModificationOptions, isErrorResponse } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import { ArrowRight, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';

interface ModifyBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  currentFlight: Flight;
  onSuccess: () => void;
}

export const ModifyBookingModal = ({
  isOpen,
  onClose,
  booking,
  currentFlight,
  onSuccess,
}: ModifyBookingModalProps) => {
  const [modificationType, setModificationType] = useState<'seat_class' | 'flight'>('seat_class');
  const [selectedSeatClass, setSelectedSeatClass] = useState(booking.seat_class);
  const [selectedFlightId, setSelectedFlightId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [options, setOptions] = useState<any>(null);

  useEffect(() => {
    if (isOpen) {
      loadOptions();
    }
  }, [isOpen]);

  const loadOptions = async () => {
    setIsLoadingOptions(true);
    try {
      const data = await getModificationOptions(booking.booking_id, currentFlight.flight_id);
      setOptions(data);
    } catch (error) {
      toast.error('Failed to load modification options');
      console.error(error);
    } finally {
      setIsLoadingOptions(false);
    }
  };

  const calculatePriceDifference = () => {
    if (modificationType === 'seat_class') {
      const currentPrice = currentFlight[booking.seat_class].price;
      const newPrice = currentFlight[selectedSeatClass].price;
      return newPrice - currentPrice;
    }
    // Flight change price calculation would go here
    return 0;
  };

  const handleModify = async () => {
    setIsLoading(true);
    try {
      const result = await modifyBooking({
        booking_id: booking.booking_id,
        new_seat_class: modificationType === 'seat_class' ? selectedSeatClass : undefined,
        new_flight_id: modificationType === 'flight' ? selectedFlightId : undefined,
      });

      if (isErrorResponse(result)) {
        toast.error(result.details || result.error);
        return;
      }

      toast.success('Booking modified successfully!');
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error.details || error.error || 'Failed to modify booking');
    } finally {
      setIsLoading(false);
    }
  };

  const priceDiff = calculatePriceDifference();
  const canModify = modificationType === 'seat_class' 
    ? selectedSeatClass !== booking.seat_class && options?.availableClasses[selectedSeatClass]
    : selectedFlightId !== null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Modify Booking" size="lg">
      {isLoadingOptions ? (
        <LoadingSpinner text="Loading options..." />
      ) : (
        <div className="space-y-6">
          {/* Modification Type Selector */}
          <div className="flex gap-2">
            <Button
              variant={modificationType === 'seat_class' ? 'primary' : 'secondary'}
              onClick={() => setModificationType('seat_class')}
              className="flex-1"
            >
              Change Seat Class
            </Button>
            <Button
              variant={modificationType === 'flight' ? 'primary' : 'secondary'}
              onClick={() => setModificationType('flight')}
              className="flex-1"
            >
              Change Flight
            </Button>
          </div>

          {/* Current Booking Info */}
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-star-white/60 mb-2">Current Booking</h3>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-star-white font-medium">
                  {currentFlight.origin} → {currentFlight.destination}
                </p>
                <p className="text-sm text-star-white/60 capitalize">
                  {booking.seat_class} Class
                </p>
              </div>
              <p className="text-lg font-bold text-star-white">
                {formatCurrency(currentFlight[booking.seat_class].price)}
              </p>
            </div>
          </div>

          {/* Modification Options */}
          {modificationType === 'seat_class' ? (
            <div>
              <h3 className="text-sm font-semibold text-star-white mb-3">Select New Class</h3>
              <SeatClassSelector
                flight={currentFlight}
                selectedClass={selectedSeatClass}
                onSelectClass={setSelectedSeatClass}
                currentClass={booking.seat_class}
              />
            </div>
          ) : (
            <div>
              <h3 className="text-sm font-semibold text-star-white mb-3">Alternative Flights</h3>
              {options?.alternativeFlights.length > 0 ? (
                <div className="space-y-2">
                  {options.alternativeFlights.map((flight: Flight) => (
                    <button
                      key={flight.flight_id}
                      onClick={() => setSelectedFlightId(flight.flight_id)}
                      className={`w-full p-4 rounded-lg border-2 transition-all ${
                        selectedFlightId === flight.flight_id
                          ? 'border-cosmic-purple bg-cosmic-purple/10'
                          : 'border-white/10 bg-white/5 hover:border-white/20'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <div className="text-left">
                          <p className="text-star-white font-medium">
                            {flight.departure_time} → {flight.arrival_time}
                          </p>
                          <p className="text-sm text-star-white/60">
                            Flight #{flight.flight_id}
                          </p>
                        </div>
                        <p className="text-star-white font-bold">
                          {formatCurrency(flight[booking.seat_class].price)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-star-white/60">
                  <AlertCircle className="mx-auto mb-2" size={32} />
                  <p>No alternative flights available for this route</p>
                </div>
              )}
            </div>
          )}

          {/* Price Difference */}
          {canModify && (
            <div className="glass-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-star-white/70">Price Difference</span>
                <div className="flex items-center gap-2">
                  <span className={`text-lg font-bold ${
                    priceDiff > 0 ? 'text-red-400' : priceDiff < 0 ? 'text-alien-green' : 'text-star-white'
                  }`}>
                    {priceDiff > 0 ? '+' : ''}{formatCurrency(Math.abs(priceDiff))}
                  </span>
                  {priceDiff !== 0 && (
                    <span className="text-xs text-star-white/60">
                      ({priceDiff > 0 ? 'Additional' : 'Refund'})
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3">
            <Button
              variant="secondary"
              onClick={onClose}
              className="flex-1"
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleModify}
              className="flex-1"
              disabled={!canModify || isLoading}
              isLoading={isLoading}
            >
              <span className="flex items-center gap-2">
                Confirm Modification
                <ArrowRight size={16} />
              </span>
            </Button>
          </div>

          {/* Info Note */}
          <p className="text-xs text-star-white/50 text-center">
            Note: Payment processing for price differences will be added in a future update
          </p>
        </div>
      )}
    </Modal>
  );
};
```

### 3.4 Update BookingCard Component

Modify [`booking_system_frontend/src/components/bookings/BookingCard.tsx`](booking_system_frontend/src/components/bookings/BookingCard.tsx:1):

```typescript
// Add new prop
interface BookingCardProps {
  booking: Booking;
  flight?: Flight;
  onCancel: (bookingId: number) => void;
  onModify?: (booking: Booking, flight: Flight) => void;  // NEW
  isCancelling?: boolean;
}

// Add modify button before cancel button
{canCancel && (
  <div className="flex gap-2">
    {onModify && flight && (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => onModify(booking, flight)}
        className="flex-1"
      >
        Modify Booking
      </Button>
    )}
    <Button
      variant="danger"
      size="sm"
      onClick={() => onCancel(booking.booking_id)}
      isLoading={isCancelling}
      className="flex-1"
    >
      Cancel Booking
    </Button>
  </div>
)}

// Show modification badge if modified
{booking.modification_count > 0 && (
  <div className="mt-2 px-2 py-1 bg-blue-500/20 rounded text-xs text-blue-400">
    Modified {booking.modification_count} time{booking.modification_count > 1 ? 's' : ''}
  </div>
)}
```

### 3.5 Update MyBookings Page

Modify [`booking_system_frontend/src/pages/MyBookings.tsx`](booking_system_frontend/src/pages/MyBookings.tsx:1):

```typescript
// Add state
const [showModifyModal, setShowModifyModal] = useState(false);
const [bookingToModify, setBookingToModify] = useState<{booking: Booking, flight: Flight} | null>(null);

// Add handler
const handleModifyClick = (booking: Booking, flight: Flight) => {
  setBookingToModify({booking, flight});
  setShowModifyModal(true);
};

// Update BookingCard usage
<BookingCard
  key={booking.booking_id}
  booking={booking}
  flight={getFlightForBooking(booking)}
  onCancel={handleCancelClick}
  onModify={handleModifyClick}  // NEW
  isCancelling={cancellingId === booking.booking_id}
/>

// Add modal
<ModifyBookingModal
  isOpen={showModifyModal}
  onClose={() => setShowModifyModal(false)}
  booking={bookingToModify?.booking}
  currentFlight={bookingToModify?.flight}
  onSuccess={loadData}
/>
```

---

## Phase 4: Testing

### 4.1 Backend Tests

Add to [`booking_system_backend/tests/test_services.py`](booking_system_backend/tests/test_services.py:1):

```python
def test_modify_booking_seat_class_upgrade(db_session):
    """Test upgrading from economy to business"""
    # Setup: Create user, flight, booking
    user = User(name="Test", email="test@example.com")
    db_session.add(user)
    db_session.commit()
    
    flight = Flight(
        origin="Earth", destination="Mars",
        departure_time="2026-06-01T10:00:00",
        arrival_time="2026-06-01T18:00:00",
        economy_price=1000, economy_seats_available=5, economy_seats_total=10,
        business_price=1500, business_seats_available=3, business_seats_total=5,
        galaxium_price=2500, galaxium_seats_available=1, galaxium_seats_total=2
    )
    db_session.add(flight)
    db_session.commit()
    
    booking = book_flight(db_session, user.user_id, user.name, flight.flight_id, 'economy')
    assert isinstance(booking, BookingOut)
    
    # Test: Upgrade to business
    result = modify_booking(db_session, booking.booking_id, new_seat_class='business')
    assert isinstance(result, BookingOut)
    assert result.seat_class == 'business'
    assert result.modification_count == 1
    assert result.original_seat_class == 'economy'
    
    # Verify seat counts
    db_session.refresh(flight)
    assert flight.economy_seats_available == 5  # Restored
    assert flight.business_seats_available == 2  # Decremented

def test_modify_booking_flight_change(db_session):
    """Test changing to different flight on same route"""
    # Setup similar to above with two flights
    # Test flight change
    # Verify seat restoration and new allocation

def test_modify_booking_unavailable_class(db_session):
    """Test modification fails when target class is full"""
    # Setup with full business class
    # Attempt upgrade
    # Verify ErrorResponse returned

def test_modify_booking_cancelled_booking(db_session):
    """Test cannot modify cancelled booking"""
    # Setup and cancel booking
    # Attempt modification
    # Verify ErrorResponse with BOOKING_NOT_MODIFIABLE
```

### 4.2 Frontend Testing Checklist

Manual testing scenarios:

- [ ] Modify button appears only on active bookings
- [ ] Modal shows current booking details correctly
- [ ] Seat class selector shows availability accurately
- [ ] Price difference calculates correctly (upgrade/downgrade)
- [ ] Cannot select unavailable seat classes
- [ ] Alternative flights display for same route
- [ ] Modification success updates booking list
- [ ] Error messages display for failed modifications
- [ ] Loading states work correctly
- [ ] Modal closes after successful modification

---

## Phase 5: Documentation

### 5.1 Update README.md

Add to user guide section:

```markdown
### Modifying a Booking

1. **View Your Bookings** - Navigate to "My Bookings" page
2. **Select Booking** - Click "Modify Booking" on any active booking
3. **Choose Modification Type**:
   - **Change Seat Class** - Upgrade or downgrade between Economy, Business, Galaxium
   - **Change Flight** - Switch to different flight on same route
4. **Review Price Difference** - See additional cost or refund amount
5. **Confirm Changes** - Click "Confirm Modification"
6. **Updated Booking** - See your modified booking with new details

**Modification Rules:**
- Only active bookings can be modified
- Seat availability must exist in target class
- Flight changes limited to same origin/destination (MVP)
- Price differences shown but not processed (payment in Phase 2)
```

### 5.2 Update Backend README

Add API endpoint documentation:

```markdown
### POST /modify

Modify an existing booking by changing seat class or flight.

**Request Body:**
```json
{
  "booking_id": 1,
  "new_seat_class": "business",  // Optional
  "new_flight_id": 5             // Optional
}
```

**Response:** `BookingOut` or `ErrorResponse`

**Business Rules:**
- Must provide at least one modification
- Only active bookings can be modified
- Target seat class must have availability
- Flight changes limited to same route (MVP)
```

---

## Implementation Checklist

### Backend
- [ ] Add modification fields to Booking model
- [ ] Create database migration script
- [ ] Implement `modify_booking()` service function
- [ ] Implement `_modify_seat_class()` helper
- [ ] Implement `_modify_flight()` helper
- [ ] Add `/modify` REST endpoint
- [ ] Add MCP tool wrapper
- [ ] Update schemas with ModifyBookingRequest
- [ ] Update BookingOut schema with modification fields
- [ ] Write unit tests for all modification scenarios
- [ ] Test error cases (unavailable, cancelled, etc.)

### Frontend
- [ ] Update Booking type with modification fields
- [ ] Add ModifyBookingRequest type
- [ ] Create `modifyBooking()` API function
- [ ] Create `getModificationOptions()` helper
- [ ] Build ModifyBookingModal component
- [ ] Add modification type selector
- [ ] Implement seat class modification UI
- [ ] Implement flight change UI
- [ ] Add price difference calculation
- [ ] Update BookingCard with Modify button
- [ ] Update MyBookings page with modal integration
- [ ] Add modification badge for modified bookings
- [ ] Test all user flows

### Documentation
- [ ] Update README with modification guide
- [ ] Update backend API docs
- [ ] Add modification examples
- [ ] Document business rules
- [ ] Create internal monologue summary

---

## Success Criteria

**MVP Complete When:**
1. Users can upgrade/downgrade seat class on same flight
2. Users can change to different flight on same route
3. Price differences displayed accurately
4. Seat availability validated before modification
5. Booking history preserved (modification count, original values)
6. Error handling for all edge cases
7. Tests pass for all scenarios
8. Documentation updated

**Phase 2 Enhancements:**
- Payment integration for price differences
- Any-route flight changes
- Modification restrictions (time-based)
- Email notifications
- Detailed modification history

---

## Risk Mitigation

**Race Conditions:**
- Use database transactions for seat updates
- Consider row-level locking for high-traffic scenarios
- Add retry logic for concurrent modifications

**Data Integrity:**
- Validate seat counts after each modification
- Add database constraints for seat availability
- Log all modifications for audit trail

**User Experience:**
- Clear error messages for all failure cases
- Show real-time availability
- Confirm modifications before applying
- Provide undo option (future enhancement)

---

## Estimated Timeline

- **Backend Implementation:** 2-3 days
- **Frontend Implementation:** 2-3 days
- **Testing & Bug Fixes:** 1-2 days
- **Documentation:** 1 day

**Total MVP:** 6-9 days (1-2 weeks)

---

## Next Steps

1. Review and approve this plan
2. Create feature branch: `feature/booking-modification`
3. Start with backend implementation (database + service layer)
4. Add API endpoint and tests
5. Build frontend components
6. Integration testing
7. Documentation updates
8. Code review and merge

Ready to proceed with implementation?