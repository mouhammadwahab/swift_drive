const Vehicle = require('../models/Vehicle');
const Notification = require('../models/Notification');

/**
 * Marks a booking completed, frees the vehicle, and notifies the customer.
 * Used after return inspection (customer) or manual provider completion.
 */
async function finalizeBookingAsCompleted(booking, options = {}) {
    const { session } = options;
    const saveOpts = session ? { session } : {};
    const updateOpts = session ? { session } : {};

    booking.status = 'completed';
    booking.actualReturnDate = new Date();
    if (booking.return) {
        booking.return.actualDate = new Date();
    }
    await booking.save(saveOpts);

    await Vehicle.findByIdAndUpdate(
        booking.vehicle,
        {
            'availability.status': 'available',
            $inc: {
                'stats.totalBookings': 1,
                'stats.totalRevenue': booking.pricing?.total || 0,
                'stats.totalDays': booking.pricing?.numberOfDays || 0
            }
        },
        updateOpts
    );

    await Notification.create([{
        recipient: {
            id: booking.customer,
            model: 'User'
        },
        type: 'booking_completed',
        title: 'Booking Completed',
        message: 'Your rental has been completed. Please leave a review!',
        relatedEntity: {
            entityType: 'booking',
            entityId: booking._id
        }
    }], updateOpts);
}

module.exports = { finalizeBookingAsCompleted };
