const damageDetectionService = require('../services/damageDetection.service');
const bookingInspection = require('../services/bookingInspection.service');
const { buildInspectionRejectionResponse } = require('../utils/inspectionRejectionResponse');
const Booking = require('../models/Booking');

function canAccessBookingDamage(req, booking) {
    const role = req.userRole;
    if (role === 'admin') return true;
    const uid = req.user._id || req.user.id;
    if (role === 'customer') {
        return String(booking.customer) === String(uid);
    }
    if (role === 'service_provider') {
        return String(booking.owner) === String(uid);
    }
    return false;
}

// Check AI service health
exports.checkHealth = async (req, res) => {
    try {
        const health = await damageDetectionService.checkHealth();
        res.json({ success: true, data: health });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Detect damage from uploaded image
exports.detectDamage = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'No image provided' });
        }

        const r = await damageDetectionService.detectFromBufferWithAnnotated(
            req.file.buffer,
            req.file.originalname
        );
        if (r.rejected) {
            return res.status(422).json(
                buildInspectionRejectionResponse([
                    {
                        filename: req.file.originalname,
                        code: r.rejection?.code,
                        message: r.rejection?.message,
                        validation: r.rejection?.validation
                    }
                ])
            );
        }

        res.json({
            success: true,
            data: {
                detections: r.detections,
                validation: r.validation,
                count: r.detections.length
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Submit pre-rental inspection
exports.submitPreRentalInspection = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one image is required (field name: images).'
            });
        }
        if (req.files.length > 4) {
            return res.status(400).json({
                success: false,
                message: 'You can upload up to 4 images only.'
            });
        }

        let result;
        try {
            result = await bookingInspection.applyPreRentalFromFiles(
                booking,
                req.files || [],
                req.user._id,
                req.body
            );
        } catch (e) {
            if (e.code === bookingInspection.INSPECTION_IMAGES_REJECTED) {
                return res
                    .status(422)
                    .json(buildInspectionRejectionResponse(e.rejectedImages));
            }
            throw e;
        }

        res.json({
            success: true,
            message: 'Pre-rental inspection completed',
            data: {
                imagesUploaded: result.imagesUploaded,
                damagesDetected: result.damagesDetected,
                damages: result.allDamages,
                rejectedImages: result.rejectedImages || []
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Submit post-rental inspection and compare
exports.submitPostRentalInspection = async (req, res) => {
    try {
        const { bookingId } = req.params;

        const booking = await Booking.findById(bookingId).populate('vehicle');
        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one image is required (field name: images).'
            });
        }
        if (req.files.length > 4) {
            return res.status(400).json({
                success: false,
                message: 'You can upload up to 4 images only.'
            });
        }

        let postResult;
        try {
            postResult = await bookingInspection.applyPostRentalFromFiles(
                booking,
                req.files || [],
                req.user._id,
                req.body
            );
        } catch (e) {
            if (e.code === bookingInspection.INSPECTION_IMAGES_REJECTED) {
                return res
                    .status(422)
                    .json(buildInspectionRejectionResponse(e.rejectedImages));
            }
            throw e;
        }
        const { comparison, vehicleVerification, rejectedImages } = postResult;

        res.json({
            success: true,
            message: 'Post-rental inspection completed',
            data: {
                comparison: comparison.summary,
                newDamages: comparison.newDamages,
                existingDamages: comparison.existingDamages,
                vehicleVerification: vehicleVerification || null,
                rejectedImages: rejectedImages || []
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Generate PDF report
exports.generateReport = async (req, res) => {
    try {
        const { bookingId } = req.params;

        const booking = await Booking.findById(bookingId).populate('vehicle');
        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }

        if (!canAccessBookingDamage(req, booking)) {
            return res.status(403).json({ success: false, message: 'Not allowed to download this report' });
        }

        const hasDamageData =
            booking.damageDetection?.comparison ||
            (booking.damageDetection?.damages?.length ?? 0) > 0;
        if (!hasDamageData) {
            return res.status(400).json({
                success: false,
                message: 'No damage comparison available. Complete post-rental inspection first.'
            });
        }

        const pdfBuffer = await damageDetectionService.generatePDFReport(
            booking,
            booking.damageDetection,
            booking.vehicle
        );

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=damage-report-${bookingId}.pdf`);
        res.send(pdfBuffer);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get comparison results
exports.getComparison = async (req, res) => {
    try {
        const { bookingId } = req.params;

        const booking = await Booking.findById(bookingId)
            .populate('vehicle')
            .select('inspection damageDetection customer vehicle owner');

        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }

        if (!canAccessBookingDamage(req, booking)) {
            return res.status(403).json({ success: false, message: 'Not allowed to view this booking damage data' });
        }

        const comp = booking.damageDetection?.comparison;
        const preImageUrls = (booking.inspection?.preRental?.images || []).map((x) => x?.url).filter(Boolean);
        const postImageUrls = (booking.inspection?.postRental?.images || []).map((x) => x?.url).filter(Boolean);
        const mapInspectionImages = (images) =>
            (images || [])
                .filter((x) => x && x.url)
                .map((x) => ({
                    url: x.url,
                    ...(x.annotatedUrl ? { annotatedUrl: x.annotatedUrl } : {})
                }));
        const preInspectionImages = mapInspectionImages(booking.inspection?.preRental?.images);
        const postInspectionImages = mapInspectionImages(booking.inspection?.postRental?.images);
        res.json({
            success: true,
            data: {
                preRentalInspection: booking.inspection?.preRental,
                postRentalInspection: booking.inspection?.postRental,
                preInspectionImages,
                postInspectionImages,
                preImageUrls,
                postImageUrls,
                damageDetection: booking.damageDetection,
                humanReadableSummary: booking.damageDetection?.humanReadableSummary,
                humanReadableDamages: booking.damageDetection?.humanReadableDamages || [],
                comparison: comp
                    ? {
                          summary: comp.summary,
                          comparedAt: comp.comparedAt,
                          newDamages: comp.newDamages,
                          existingDamages: comp.existingDamages,
                          possiblyRepaired: comp.possiblyRepaired
                      }
                    : undefined
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * POST /api/damage/ai/compare — proxy to ai-fyp /compare
 * Body: { before_detections: [], after_detections: [] }
 */
exports.aiCompareProxy = async (req, res) => {
    try {
        const body = req.body || {};
        const before = body.before_detections;
        const after = body.after_detections;
        if (!Array.isArray(before) || !Array.isArray(after)) {
            return res.status(400).json({
                success: false,
                message: 'Request body must include before_detections and after_detections arrays'
            });
        }
        const data = await damageDetectionService.compareViaAiService(before, after);
        res.json({ success: true, data });
    } catch (error) {
        const rawStatus = error.response?.status;
        const status =
            typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
        const msg = error.response?.data?.error || error.response?.data?.detail || error.message;
        res.status(status).json({
            success: false,
            message: typeof msg === 'string' ? msg : 'AI compare failed'
        });
    }
};
