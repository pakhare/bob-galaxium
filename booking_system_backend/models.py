from sqlalchemy import Column, Integer, String, ForeignKey, CheckConstraint
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

class User(Base):
    __tablename__ = 'users'
    user_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)

class Flight(Base):
    __tablename__ = 'flights'
    flight_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    origin = Column(String, nullable=False)
    destination = Column(String, nullable=False)
    departure_time = Column(String, nullable=False)
    arrival_time = Column(String, nullable=False)
    
    # Deprecated fields (kept for backward compatibility)
    price = Column(Integer, nullable=False)
    seats_available = Column(Integer, nullable=False)
    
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
    
    __table_args__ = (
        CheckConstraint('economy_seats_available >= 0', name='check_economy_seats_positive'),
        CheckConstraint('business_seats_available >= 0', name='check_business_seats_positive'),
        CheckConstraint('galaxium_seats_available >= 0', name='check_galaxium_seats_positive'),
        CheckConstraint('economy_seats_available <= economy_seats_total', name='check_economy_seats_valid'),
        CheckConstraint('business_seats_available <= business_seats_total', name='check_business_seats_valid'),
        CheckConstraint('galaxium_seats_available <= galaxium_seats_total', name='check_galaxium_seats_valid'),
    )

class Booking(Base):
    __tablename__ = 'bookings'
    booking_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey('users.user_id'), nullable=False)
    flight_id = Column(Integer, ForeignKey('flights.flight_id'), nullable=False)
    seat_class = Column(String, nullable=False, default='economy')
    status = Column(String, nullable=False)
    booking_time = Column(String, nullable=False)
    
    # Modification tracking fields
    modified_at = Column(String, nullable=True)
    modification_count = Column(Integer, default=0)
    original_flight_id = Column(Integer, nullable=True)
    original_seat_class = Column(String, nullable=True)