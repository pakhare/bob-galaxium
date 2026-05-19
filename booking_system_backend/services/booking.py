from sqlalchemy.orm import Session
from datetime import datetime
from models import User, Flight, Booking
from schemas import BookingOut, ErrorResponse


def book_flight(
    db: Session,
    user_id: int,
    name: str,
    flight_id: int,
    seat_class: str = 'economy'
) -> BookingOut | ErrorResponse:
    """Book a seat on a specific flight for a user in the specified class."""
    
    # Validate seat class
    valid_classes = ['economy', 'business', 'galaxium']
    seat_class = seat_class.lower()
    if seat_class not in valid_classes:
        return ErrorResponse(
            error="Invalid seat class",
            error_code="INVALID_SEAT_CLASS",
            details=f"Seat class must be one of {valid_classes}. Received: {seat_class}"
        )
    
    # Check flight exists
    flight = db.query(Flight).filter(Flight.flight_id == flight_id).first()
    if not flight:
        return ErrorResponse(
            error="Flight not found",
            error_code="FLIGHT_NOT_FOUND",
            details=f"The specified flight_id {flight_id} does not exist in our system. Please check the flight_id or use list_flights to see available flights."
        )
    
    # Check seats available for the specific class
    seats_attr = f"{seat_class}_seats_available"
    seats_available = getattr(flight, seats_attr)
    
    if seats_available < 1:
        return ErrorResponse(
            error=f"No {seat_class} seats available",
            error_code="SEAT_CLASS_UNAVAILABLE",
            details=f"The {seat_class.capitalize()} class is fully booked on this flight. "
                   f"Please try a different class or another flight."
        )
    
    # Check user exists and name matches
    user = db.query(User).filter(User.user_id == user_id, User.name == name).first()
    if not user:
        existing_user = db.query(User).filter(User.user_id == user_id).first()
        if existing_user:
            return ErrorResponse(
                error="Name mismatch",
                error_code="NAME_MISMATCH",
                details=f"User ID {user_id} exists but the name '{name}' does not match the registered name '{existing_user.name}'. Please verify the user's name or use the correct name for this user ID."
            )
        else:
            return ErrorResponse(
                error="User not found",
                error_code="USER_NOT_FOUND",
                details=f"User with ID {user_id} is not registered in our system. The user might need to register first, or you may need to check if the user_id is correct."
            )
    
    # Create booking
    setattr(flight, seats_attr, seats_available - 1)
    # Also update deprecated field for backward compatibility
    flight.seats_available = (
        flight.economy_seats_available +
        flight.business_seats_available +
        flight.galaxium_seats_available
    )
    new_booking = Booking(
        user_id=user_id,
        flight_id=flight_id,
        seat_class=seat_class,
        status="booked",
        booking_time=datetime.utcnow().isoformat()
    )
    db.add(new_booking)
    db.commit()
    db.refresh(new_booking)
    return BookingOut.model_validate(new_booking)


def cancel_booking(db: Session, booking_id: int) -> BookingOut | ErrorResponse:
    """Cancel an existing booking by its booking_id."""
    booking = db.query(Booking).filter(Booking.booking_id == booking_id).first()
    if not booking:
        return ErrorResponse(
            error="Booking not found",
            error_code="BOOKING_NOT_FOUND",
            details=f"Booking with ID {booking_id} not found. The booking may have been deleted or the booking_id may be incorrect. Please verify the booking_id or check if the booking exists."
        )

    if booking.status == "cancelled":
        return ErrorResponse(
            error="Booking already cancelled",
            error_code="ALREADY_CANCELLED",
            details=f"Booking {booking_id} is already cancelled and cannot be cancelled again. The booking status is currently '{booking.status}'. If you need to make changes, please contact support."
        )

    # Restore seat to the appropriate class
    flight = db.query(Flight).filter(Flight.flight_id == booking.flight_id).first()
    if flight:
        seats_attr = f"{booking.seat_class}_seats_available"
        current_seats = getattr(flight, seats_attr)
        setattr(flight, seats_attr, current_seats + 1)
        # Also update deprecated field for backward compatibility
        flight.seats_available = (
            flight.economy_seats_available +
            flight.business_seats_available +
            flight.galaxium_seats_available
        )

    booking.status = "cancelled"
    db.commit()
    db.refresh(booking)
    return BookingOut.model_validate(booking)


def get_bookings(db: Session, user_id: int) -> list[BookingOut]:
    """Retrieve all bookings for a specific user."""
    bookings = db.query(Booking).filter(Booking.user_id == user_id).all()
    return [BookingOut.model_validate(b) for b in bookings]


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
    """Helper: Modify seat class on same flight."""
    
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
    """Helper: Modify to different flight."""
    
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
