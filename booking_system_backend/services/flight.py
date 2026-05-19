from sqlalchemy.orm import Session
from models import Flight
from schemas import FlightOut


def list_flights(db: Session) -> list[FlightOut]:
    """List all available flights with seat class information."""
    flights = db.query(Flight).all()
    return [FlightOut.from_flight_model(f) for f in flights]


def get_flight_by_id(db: Session, flight_id: int) -> FlightOut | None:
    """Get a specific flight by ID."""
    flight = db.query(Flight).filter(Flight.flight_id == flight_id).first()
    if not flight:
        return None
    return FlightOut.from_flight_model(flight)
