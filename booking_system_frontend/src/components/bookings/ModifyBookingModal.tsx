import { useState } from 'react';
import type { Booking, Flight, SeatClass } from '../../types';
import { Modal, Button } from '../common';
import { SeatClassSelector } from './SeatClassSelector';
import { ArrowRight, AlertCircle } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { modifyBooking, isErrorResponse } from '../../services/api';
import toast from 'react-hot-toast';

interface ModifyBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  currentFlight: Flight;
  onSuccess: () => void;
}

/**
 * Modal for modifying an existing booking (seat class changes).
 */
export const ModifyBookingModal = ({
  isOpen,
  onClose,
  booking,
  currentFlight,
  onSuccess,
}: ModifyBookingModalProps) => {
  const [selectedSeatClass, setSelectedSeatClass] = useState<SeatClass>(booking.seat_class);
  const [isLoading, setIsLoading] = useState(false);

  const calculatePriceDifference = () => {
    const currentPrice = currentFlight[booking.seat_class].price;
    const newPrice = currentFlight[selectedSeatClass].price;
    return newPrice - currentPrice;
  };

  const handleModify = async () => {
    if (selectedSeatClass === booking.seat_class) {
      toast.error('Please select a different seat class');
      return;
    }

    setIsLoading(true);
    try {
      const result = await modifyBooking(booking.booking_id, {
        new_seat_class: selectedSeatClass,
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
  const canModify = selectedSeatClass !== booking.seat_class && 
                    currentFlight[selectedSeatClass].seats_available > 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Modify Booking" size="lg">
      <div className="space-y-6">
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

        {/* Seat Class Selection */}
        <div>
          <h3 className="text-sm font-semibold text-star-white mb-3">Select New Class</h3>
          <SeatClassSelector
            economy={currentFlight.economy}
            business={currentFlight.business}
            galaxium={currentFlight.galaxium}
            selectedClass={selectedSeatClass}
            onSelectClass={setSelectedSeatClass}
          />
        </div>

        {/* Price Difference */}
        {canModify && priceDiff !== 0 && (
          <div className="glass-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-star-white/70">Price Difference</span>
              <div className="flex items-center gap-2">
                <span className={`text-lg font-bold ${
                  priceDiff > 0 ? 'text-red-400' : 'text-alien-green'
                }`}>
                  {priceDiff > 0 ? '+' : ''}{formatCurrency(Math.abs(priceDiff))}
                </span>
                <span className="text-xs text-star-white/60">
                  ({priceDiff > 0 ? 'Additional' : 'Refund'})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Warning if same class */}
        {selectedSeatClass === booking.seat_class && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-solar-orange/10 border border-solar-orange/30">
            <AlertCircle className="text-solar-orange" size={20} />
            <p className="text-sm text-solar-orange">
              Please select a different seat class to modify your booking
            </p>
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
    </Modal>
  );
};

// Made with Bob