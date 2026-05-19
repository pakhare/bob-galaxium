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

// Made with Bob
