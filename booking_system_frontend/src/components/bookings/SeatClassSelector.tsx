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

// Made with Bob
