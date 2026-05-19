# Frontend Implementation for Seat Classes

## Overview
Update the React frontend to display seat class options, allow users to select their preferred class, and show class-specific pricing and availability. The UI should be intuitive, visually appealing, and maintain the cosmic theme.

## Type Definitions

### File: `booking_system_frontend/src/types/index.ts`

```typescript
// Update existing Flight interface
export interface SeatClassInfo {
  price: number;
  seats_available: number;
  seats_total: number;
}

export interface Flight {
  flight_id: number;
  origin: string;
  destination: string;
  departure_time: string;
  arrival_time: string;
  
  // Deprecated (kept for backward compatibility)
  price: number;
  seats_available: number;
  
  // New seat class information
  economy: SeatClassInfo;
  business: SeatClassInfo;
  galaxium: SeatClassInfo;
}

// Update existing Booking interface
export interface Booking {
  booking_id: number;
  user_id: number;
  flight_id: number;
  seat_class: 'economy' | 'business' | 'galaxium';  // NEW
  status: 'booked' | 'cancelled' | 'completed';
  booking_time: string;
}

// Update existing BookingRequest interface
export interface BookingRequest {
  user_id: number;
  name: string;
  flight_id: number;
  seat_class: 'economy' | 'business' | 'galaxium';  // NEW
}

// New type for seat class selection
export type SeatClass = 'economy' | 'business' | 'galaxium';

export interface SeatClassOption {
  id: SeatClass;
  name: string;
  description: string;
  icon: string;  // Icon identifier
  color: string;  // Tailwind color class
}
```

## API Service Updates

### File: `booking_system_frontend/src/services/api.ts`

```typescript
// Update bookFlight function signature
export const bookFlight = async (
  userId: number,
  name: string,
  flightId: number,
  seatClass: SeatClass = 'economy'  // NEW parameter
): Promise<Booking> => {
  const response = await fetch(`${API_URL}/book`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      user_id: userId, 
      name, 
      flight_id: flightId,
      seat_class: seatClass  // NEW
    }),
  });

  const data = await response.json();
  
  if (!response.ok || !data.success) {
    if (isErrorResponse(data)) {
      throw new Error(data.error);
    }
    throw new Error('Failed to book flight');
  }

  return data.booking;
};
```

## Component Updates

### 1. FlightCard Component

**File: `booking_system_frontend/src/components/flights/FlightCard.tsx`**

**Changes:**
- Display all three seat classes with individual pricing
- Show availability for each class
- Visual indicators for class tiers (icons, colors)
- Highlight sold-out classes
- Update "Book Now" to show starting price

```tsx
import type { Flight, SeatClass } from '../../types';
import { Card, Button } from '../common';
import { Plane, Clock, Users, Crown, Briefcase, Ticket } from 'lucide-react';
import { formatCurrency, formatDate, formatTime, calculateDuration } from '../../utils/formatters';
import { motion } from 'framer-motion';

interface FlightCardProps {
  flight: Flight;
  onBook: (flight: Flight) => void;
}

export const FlightCard = ({ flight, onBook }: FlightCardProps) => {
  const totalSeatsAvailable = 
    flight.economy.seats_available + 
    flight.business.seats_available + 
    flight.galaxium.seats_available;
  
  const isSoldOut = totalSeatsAvailable === 0;

  const seatClasses = [
    {
      id: 'economy' as SeatClass,
      name: 'Economy',
      icon: Ticket,
      color: 'text-blue-400',
      bgColor: 'bg-blue-500/10',
      info: flight.economy
    },
    {
      id: 'business' as SeatClass,
      name: 'Business',
      icon: Briefcase,
      color: 'text-purple-400',
      bgColor: 'bg-purple-500/10',
      info: flight.business
    },
    {
      id: 'galaxium' as SeatClass,
      name: 'Galaxium',
      icon: Crown,
      color: 'text-amber-400',
      bgColor: 'bg-amber-500/10',
      info: flight.galaxium
    }
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.3 }}
    >
      <Card className="h-full flex flex-col">
        {/* Route Header */}
        <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-cosmic-gradient">
              <Plane className="text-white" size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-star-white">
                {flight.origin} → {flight.destination}
              </h3>
              <p className="text-sm text-star-white/60">
                Flight #{flight.flight_id}
              </p>
            </div>
          </div>
        </div>

        {/* Flight Details */}
        <div className="space-y-3 mb-4">
          {/* Departure & Arrival */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-star-white/60 mb-1">Departure</p>
              <p className="text-sm font-medium text-star-white">
                {formatDate(flight.departure_time, 'MMM dd, yyyy')}
              </p>
              <p className="text-lg font-bold text-cosmic-purple">
                {formatTime(flight.departure_time)}
              </p>
            </div>
            <div>
              <p className="text-xs text-star-white/60 mb-1">Arrival</p>
              <p className="text-sm font-medium text-star-white">
                {formatDate(flight.arrival_time, 'MMM dd, yyyy')}
              </p>
              <p className="text-lg font-bold text-cosmic-purple">
                {formatTime(flight.arrival_time)}
              </p>
            </div>
          </div>

          {/* Duration */}
          <div className="flex items-center gap-2 text-star-white/70">
            <Clock size={16} />
            <span className="text-sm">
              Duration: {calculateDuration(flight.departure_time, flight.arrival_time)}
            </span>
          </div>
        </div>

        {/* Seat Classes */}
        <div className="space-y-2 mb-4 flex-1">
          <p className="text-xs text-star-white/60 font-semibold uppercase tracking-wider mb-2">
            Available Classes
          </p>
          {seatClasses.map((seatClass) => {
            const Icon = seatClass.icon;
            const isClassSoldOut = seatClass.info.seats_available === 0;
            const isLowSeats = seatClass.info.seats_available <= 1 && !isClassSoldOut;

            return (
              <div
                key={seatClass.id}
                className={`flex items-center justify-between p-3 rounded-lg ${seatClass.bgColor} 
                  ${isClassSoldOut ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={seatClass.color} size={20} />
                  <div>
                    <p className={`font-semibold ${seatClass.color}`}>
                      {seatClass.name}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-star-white/60">
                      <Users size={12} />
                      <span className={isLowSeats ? 'text-solar-orange font-semibold' : ''}>
                        {isClassSoldOut 
                          ? 'Sold Out' 
                          : `${seatClass.info.seats_available} available`
                        }
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-star-white">
                    {formatCurrency(seatClass.info.price)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Book Button */}
        <Button
          onClick={() => onBook(flight)}
          disabled={isSoldOut}
          className="w-full"
        >
          {isSoldOut ? 'Sold Out' : `Book from ${formatCurrency(flight.economy.price)}`}
        </Button>
      </Card>
    </motion.div>
  );
};
```

### 2. New SeatClassSelector Component

**File: `booking_system_frontend/src/components/bookings/SeatClassSelector.tsx`**

Create a new component for selecting seat class during booking:

```tsx
import { Crown, Briefcase, Ticket } from 'lucide-react';
import type { SeatClass, SeatClassInfo } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { motion } from 'framer-motion';

interface SeatClassSelectorProps {
  economy: SeatClassInfo;
  business: SeatClassInfo;
  galaxium: SeatClassInfo;
  selectedClass: SeatClass;
  onSelectClass: (seatClass: SeatClass) => void;
}

export const SeatClassSelector = ({
  economy,
  business,
  galaxium,
  selectedClass,
  onSelectClass,
}: SeatClassSelectorProps) => {
  const classes = [
    {
      id: 'economy' as SeatClass,
      name: 'Economy',
      description: 'Comfortable seating for budget-conscious travelers',
      icon: Ticket,
      color: 'blue',
      info: economy,
    },
    {
      id: 'business' as SeatClass,
      name: 'Business',
      description: 'Premium comfort with extra amenities',
      icon: Briefcase,
      color: 'purple',
      info: business,
    },
    {
      id: 'galaxium' as SeatClass,
      name: 'Galaxium',
      description: 'Ultimate luxury experience across the cosmos',
      icon: Crown,
      color: 'amber',
      info: galaxium,
    },
  ];

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-star-white mb-4">
        Select Your Class
      </h3>
      {classes.map((seatClass) => {
        const Icon = seatClass.icon;
        const isAvailable = seatClass.info.seats_available > 0;
        const isSelected = selectedClass === seatClass.id;
        const isLowSeats = seatClass.info.seats_available <= 1 && isAvailable;

        return (
          <motion.button
            key={seatClass.id}
            onClick={() => isAvailable && onSelectClass(seatClass.id)}
            disabled={!isAvailable}
            whileHover={isAvailable ? { scale: 1.02 } : {}}
            whileTap={isAvailable ? { scale: 0.98 } : {}}
            className={`w-full p-4 rounded-lg border-2 transition-all text-left
              ${isSelected 
                ? `border-${seatClass.color}-500 bg-${seatClass.color}-500/20` 
                : 'border-white/10 bg-space-dark/50'
              }
              ${!isAvailable ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-white/30'}
            `}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-3 flex-1">
                <div className={`p-2 rounded-lg bg-${seatClass.color}-500/20`}>
                  <Icon className={`text-${seatClass.color}-400`} size={24} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className={`font-bold text-${seatClass.color}-400`}>
                      {seatClass.name}
                    </h4>
                    {isSelected && (
                      <span className="text-xs bg-cosmic-gradient text-white px-2 py-0.5 rounded-full">
                        Selected
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-star-white/70 mb-2">
                    {seatClass.description}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-star-white/60">
                    <span className={isLowSeats ? 'text-solar-orange font-semibold' : ''}>
                      {isAvailable 
                        ? `${seatClass.info.seats_available} seat${seatClass.info.seats_available !== 1 ? 's' : ''} left`
                        : 'Sold Out'
                      }
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-star-white">
                  {formatCurrency(seatClass.info.price)}
                </p>
              </div>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
};
```

### 3. Update BookingModal Component

**File: `booking_system_frontend/src/components/bookings/BookingModal.tsx`**

**Changes:**
- Add seat class selection step
- Show selected class in confirmation
- Pass seat class to booking API

```tsx
import { useState } from 'react';
import { Modal, Button, LoadingSpinner } from '../common';
import { SeatClassSelector } from './SeatClassSelector';
import type { Flight, SeatClass } from '../../types';
import { useUser } from '../../hooks/useUser';
import { bookFlight } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import toast from 'react-hot-toast';

interface BookingModalProps {
  flight: Flight | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const BookingModal = ({ flight, isOpen, onClose, onSuccess }: BookingModalProps) => {
  const { user } = useUser();
  const [selectedClass, setSelectedClass] = useState<SeatClass>('economy');
  const [isBooking, setIsBooking] = useState(false);

  if (!flight || !user) return null;

  const selectedClassInfo = flight[selectedClass];

  const handleBook = async () => {
    setIsBooking(true);
    try {
      await bookFlight(user.user_id, user.name, flight.flight_id, selectedClass);
      toast.success(`Successfully booked ${selectedClass} class!`);
      onSuccess();
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Failed to book flight');
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Complete Your Booking">
      <div className="space-y-6">
        {/* Flight Summary */}
        <div className="p-4 rounded-lg bg-space-dark/50 border border-white/10">
          <h3 className="font-semibold text-star-white mb-2">
            {flight.origin} → {flight.destination}
          </h3>
          <p className="text-sm text-star-white/60">
            Flight #{flight.flight_id}
          </p>
        </div>

        {/* Seat Class Selection */}
        <SeatClassSelector
          economy={flight.economy}
          business={flight.business}
          galaxium={flight.galaxium}
          selectedClass={selectedClass}
          onSelectClass={setSelectedClass}
        />

        {/* Booking Summary */}
        <div className="p-4 rounded-lg bg-cosmic-gradient/10 border border-cosmic-purple/30">
          <div className="flex justify-between items-center mb-2">
            <span className="text-star-white/70">Passenger:</span>
            <span className="font-semibold text-star-white">{user.name}</span>
          </div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-star-white/70">Class:</span>
            <span className="font-semibold text-star-white capitalize">{selectedClass}</span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-white/10">
            <span className="text-lg font-semibold text-star-white">Total:</span>
            <span className="text-2xl font-bold text-alien-green">
              {formatCurrency(selectedClassInfo.price)}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <Button
            onClick={onClose}
            variant="secondary"
            className="flex-1"
            disabled={isBooking}
          >
            Cancel
          </Button>
          <Button
            onClick={handleBook}
            className="flex-1"
            disabled={isBooking || selectedClassInfo.seats_available === 0}
          >
            {isBooking ? <LoadingSpinner size="sm" /> : 'Confirm Booking'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
```

### 4. Update BookingCard Component

**File: `booking_system_frontend/src/components/bookings/BookingCard.tsx`**

**Changes:**
- Display seat class badge
- Show class-specific styling

```tsx
// Add seat class badge display
<div className="flex items-center gap-2 mb-2">
  <span className={`px-3 py-1 rounded-full text-xs font-semibold
    ${booking.seat_class === 'economy' ? 'bg-blue-500/20 text-blue-400' : ''}
    ${booking.seat_class === 'business' ? 'bg-purple-500/20 text-purple-400' : ''}
    ${booking.seat_class === 'galaxium' ? 'bg-amber-500/20 text-amber-400' : ''}
  `}>
    {booking.seat_class.charAt(0).toUpperCase() + booking.seat_class.slice(1)} Class
  </span>
</div>
```

## Visual Design Guidelines

### Color Scheme for Classes
- **Economy**: Blue tones (`blue-400`, `blue-500`)
- **Business**: Purple tones (`purple-400`, `purple-500`)
- **Galaxium**: Amber/Gold tones (`amber-400`, `amber-500`)

### Icons
- **Economy**: `Ticket` icon (Lucide)
- **Business**: `Briefcase` icon (Lucide)
- **Galaxium**: `Crown` icon (Lucide)

### Responsive Design
- Mobile: Stack seat class options vertically
- Tablet/Desktop: Display in grid or side-by-side
- Ensure touch targets are at least 44px for mobile

## Files to Create/Modify

### New Files
1. `booking_system_frontend/src/components/bookings/SeatClassSelector.tsx`

### Modified Files
1. `booking_system_frontend/src/types/index.ts` - Update type definitions
2. `booking_system_frontend/src/services/api.ts` - Add seat_class parameter
3. `booking_system_frontend/src/components/flights/FlightCard.tsx` - Display all classes
4. `booking_system_frontend/src/components/bookings/BookingModal.tsx` - Add class selection
5. `booking_system_frontend/src/components/bookings/BookingCard.tsx` - Show class badge

## Testing Checklist

- [ ] Flight cards display all three classes correctly
- [ ] Seat class selector shows availability accurately
- [ ] Sold-out classes are disabled and visually indicated
- [ ] Selected class is highlighted in the modal
- [ ] Booking includes correct seat class
- [ ] Booking confirmation shows selected class
- [ ] My Bookings page displays class badges
- [ ] Responsive design works on mobile/tablet/desktop
- [ ] Low seat warnings appear correctly
- [ ] Price formatting is consistent across all views

## Accessibility Considerations

1. Add ARIA labels to seat class buttons
2. Ensure color is not the only indicator (use icons + text)
3. Keyboard navigation for seat class selection
4. Screen reader announcements for availability changes
5. Focus management in modal dialogs

## Performance Optimization

1. Memoize seat class calculations
2. Lazy load booking modal
3. Optimize re-renders with React.memo where appropriate
4. Use CSS transitions instead of JS animations where possible