/**
 * Shared booking inspection persistence (Cloudinary + AI detections + comparison).
 * Used by damage routes, customer pre-inspection, and provider end-ride flow.
 */

const { cloudinary } = require('../config/cloudinary');
const damageDetectionService = require('./damageDetection.service');
const Notification = require('../models/Notification');
const sharp = require('sharp');

const { mapDamageType, calculateSeverity, extractLocationFromClassName } = damageDetectionService;

/** Thrown when every uploaded file fails ai-fyp image gates (422). */
const INSPECTION_IMAGES_REJECTED = 'INSPECTION_IMAGES_REJECTED';

function toPlainDetections(list) {
    if (!list || !list.length) return [];
    return list.map((d) => (d && typeof d.toObject === 'function' ? d.toObject() : { ...d }));
}

function toStoredDetection(det) {
    const n = damageDetectionService.normalizeDetection(det);
    return {
        class: n.class != null ? String(n.class) : '',
        confidence: typeof n.confidence === 'number' ? n.confidence : parseFloat(n.confidence) || 0,
        bbox: n.bbox
    };
}

function toDamageSchemaRow(nd) {
    const cls = String(nd.class || 'unknown');
    const type = mapDamageType(cls);
    let severity = nd.severity;
    if (!severity || typeof severity !== 'string') {
        severity = calculateSeverity(nd);
    }
    const sevEnum = ['minor', 'moderate', 'major', 'severe'].includes(severity) ? severity : 'moderate';
    const location = extractLocationFromClassName(cls);
    const conf = typeof nd.confidence === 'number' ? nd.confidence : parseFloat(nd.confidence) || 0;
    return {
        type,
        severity: sevEnum,
        location,
        imageUrl: undefined,
        aiConfidence: Math.min(100, Math.max(0, Math.round(conf * 100)))
    };
}

/**
 * Upload a PNG buffer (annotated frame) to Cloudinary next to inspection originals.
 */
async function uploadAnnotatedPng(bookingId, phaseFolder, buffer) {
    return new Promise((resolve, reject) => {
        cloudinary.uploader
            .upload_stream(
                {
                    folder: `swiftdrive/inspections/${bookingId}/${phaseFolder}/annotated`,
                    resource_type: 'image'
                },
                (error, uploadResult) => (error ? reject(error) : resolve(uploadResult))
            )
            .end(buffer);
    });
}

const _sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * ai-fyp returns annotated frames as PNG which can be very large.
 * Convert + resize to keep Cloudinary uploads under common limits.
 * @param {Buffer} buf
 * @returns {Promise<Buffer>}
 */
async function compressAnnotatedForCloudinary(buf) {
    // Keep aspect ratio; cap size to reduce file weight.
    const out = await sharp(buf)
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 78, mozjpeg: true })
        .toBuffer();
    return out;
}

/**
 * Cloudinary can occasionally fail on burst uploads; retry a few times.
 */
async function uploadAnnotatedPngWithRetry(bookingId, phaseFolder, buffer, fileLabel) {
    const maxAttempts = 3;
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
            const payload = await compressAnnotatedForCloudinary(buffer);
            return await uploadAnnotatedPng(bookingId, phaseFolder, payload);
        } catch (e) {
            lastErr = e;
            const detail = e?.error || e?.message || String(e);
            if (attempt < maxAttempts) {
                console.warn(
                    `[inspection] annotated upload attempt ${attempt}/${maxAttempts} failed booking=${bookingId} phase=${phaseFolder} file=${fileLabel}: ${detail}`
                );
                await _sleep(350 * attempt);
            }
        }
    }
    const finalDetail = lastErr?.error || lastErr?.message || String(lastErr);
    console.error(
        `[inspection] annotated upload FAILED after ${maxAttempts} attempts booking=${bookingId} phase=${phaseFolder} file=${fileLabel}: ${finalDetail}`
    );
    throw lastErr;
}

function humanizeDamage(nd) {
    const cls = String(nd.class || 'unknown');
    const type = mapDamageType(cls).replace(/_/g, ' ');
    const severity = String(nd.severity || calculateSeverity(nd) || 'moderate');
    const location = extractLocationFromClassName(cls).replace(/_/g, ' ');
    const conf = typeof nd.confidence === 'number' ? nd.confidence : parseFloat(nd.confidence) || 0;
    const confPct = Math.min(100, Math.max(0, Math.round(conf * 100)));
    return `${severity.charAt(0).toUpperCase() + severity.slice(1)} ${type} detected on ${location} (AI confidence ${confPct}%).`;
}

/**
 * Upload files to Cloudinary, run AI on each buffer, persist pre-rental inspection.
 * @param {import('mongoose').Document} booking
 * @param {Express.Multer.File[]} files
 * @param {import('mongoose').Types.ObjectId} actorId - customer or provider uploading
 * @param {{ mileage?: string|number, fuelLevel?: string|number, notes?: string }} body
 */
async function applyPreRentalFromFiles(booking, files, actorId, body = {}) {
    const bookingId = String(booking._id);
    const { mileage, fuelLevel, notes } = body;
    const imageUrls = [];
    const allDamages = [];
    const imageEntries = [];
    const rejectedImages = [];

    if (files && files.length > 0) {
        for (const file of files) {
            const {
                detections,
                annotatedPngBuffer,
                rejected,
                rejection,
                validation
            } = await damageDetectionService.detectFromBufferWithAnnotated(file.buffer, file.originalname);
            if (rejected) {
                rejectedImages.push({
                    filename: file.originalname,
                    code: rejection?.code,
                    message: rejection?.message,
                    validation: rejection?.validation
                });
                continue;
            }

            const result = await new Promise((resolve, reject) => {
                cloudinary.uploader
                    .upload_stream(
                        { folder: `swiftdrive/inspections/${bookingId}/pre-rental` },
                        (error, uploadResult) => (error ? reject(error) : resolve(uploadResult))
                    )
                    .end(file.buffer);
            });
            imageUrls.push(result.secure_url);
            allDamages.push(...detections);
            if (detections.length > 0 && (!annotatedPngBuffer || !Buffer.isBuffer(annotatedPngBuffer) || !annotatedPngBuffer.length)) {
                console.warn(
                    `[inspection] AI returned ${detections.length} detection(s) but no annotated_image buffer booking=${bookingId} phase=pre-rental file=${file.originalname}`
                );
            }
            let annotatedUrl;
            if (annotatedPngBuffer && Buffer.isBuffer(annotatedPngBuffer) && annotatedPngBuffer.length > 0) {
                try {
                    const ann = await uploadAnnotatedPngWithRetry(
                        bookingId,
                        'pre-rental',
                        annotatedPngBuffer,
                        file.originalname
                    );
                    annotatedUrl = ann.secure_url;
                } catch (e) {
                    console.error('pre-rental annotated upload exhausted retries:', e?.message || e);
                }
            }
            imageEntries.push({
                url: result.secure_url,
                ...(annotatedUrl ? { annotatedUrl } : {}),
                ...(validation ? { aiValidation: validation } : {}),
                uploadedBy: actorId
            });
        }
    }

    if (files && files.length > 0 && imageEntries.length === 0 && rejectedImages.length > 0) {
        const err = new Error(
            'All inspection images were rejected (blank, too blurry, or no vehicle detected). Retake photos and try again.'
        );
        err.code = INSPECTION_IMAGES_REJECTED;
        err.rejectedImages = rejectedImages;
        throw err;
    }

    if (!booking.inspection) booking.inspection = {};
    booking.inspection.preRental = {
        images: imageEntries.length
            ? imageEntries
            : imageUrls.map((url) => ({
                  url,
                  uploadedBy: actorId
              })),
        mileage: parseInt(mileage, 10) || 0,
        fuelLevel: Math.min(100, Math.max(0, parseInt(fuelLevel, 10) || 100)),
        notes: notes || '',
        completedAt: new Date(),
        completedBy: actorId
    };

    if (!booking.damageDetection) booking.damageDetection = {};
    booking.damageDetection.preRentalDetections = allDamages.map(toStoredDetection);
    booking.damageDetection.required = true;

    await booking.save();

    return {
        imageUrls,
        allDamages,
        imagesUploaded: imageUrls.length,
        damagesDetected: allDamages.length,
        rejectedImages
    };
}

/**
 * Post-rental: upload, detect, compare with pre, persist comparison + damages.
 * @returns {import('./damageDetection.service').compareDamages return shape}
 */
async function applyPostRentalFromFiles(booking, files, actorId, body = {}) {
    const bookingId = String(booking._id);
    const { mileage, fuelLevel, notes } = body;
    const imageUrls = [];
    const allDamages = [];
    const imageEntries = [];
    const rejectedImages = [];

    if (files && files.length > 0) {
        for (const file of files) {
            const {
                detections,
                annotatedPngBuffer,
                rejected,
                rejection,
                validation
            } = await damageDetectionService.detectFromBufferWithAnnotated(file.buffer, file.originalname);
            if (rejected) {
                rejectedImages.push({
                    filename: file.originalname,
                    code: rejection?.code,
                    message: rejection?.message,
                    validation: rejection?.validation
                });
                continue;
            }

            const result = await new Promise((resolve, reject) => {
                cloudinary.uploader
                    .upload_stream(
                        { folder: `swiftdrive/inspections/${bookingId}/post-rental` },
                        (error, uploadResult) => (error ? reject(error) : resolve(uploadResult))
                    )
                    .end(file.buffer);
            });
            imageUrls.push(result.secure_url);
            allDamages.push(...detections);
            if (detections.length > 0 && (!annotatedPngBuffer || !Buffer.isBuffer(annotatedPngBuffer) || !annotatedPngBuffer.length)) {
                console.warn(
                    `[inspection] AI returned ${detections.length} detection(s) but no annotated_image buffer booking=${bookingId} phase=post-rental file=${file.originalname}`
                );
            }
            let annotatedUrl;
            if (annotatedPngBuffer && Buffer.isBuffer(annotatedPngBuffer) && annotatedPngBuffer.length > 0) {
                try {
                    const ann = await uploadAnnotatedPngWithRetry(
                        bookingId,
                        'post-rental',
                        annotatedPngBuffer,
                        file.originalname
                    );
                    annotatedUrl = ann.secure_url;
                } catch (e) {
                    console.error('post-rental annotated upload exhausted retries:', e?.message || e);
                }
            }
            imageEntries.push({
                url: result.secure_url,
                ...(annotatedUrl ? { annotatedUrl } : {}),
                ...(validation ? { aiValidation: validation } : {}),
                uploadedBy: actorId
            });
        }
    }

    if (files && files.length > 0 && imageEntries.length === 0 && rejectedImages.length > 0) {
        const err = new Error(
            'All return inspection images were rejected (blank, too blurry, or no vehicle detected). Retake photos and try again.'
        );
        err.code = INSPECTION_IMAGES_REJECTED;
        err.rejectedImages = rejectedImages;
        throw err;
    }

    const preUrls = (booking.inspection?.preRental?.images || []).map((x) => x?.url).filter(Boolean);
    let vehicleVerification = null;
    if (preUrls.length > 0 && imageUrls.length > 0) {
        try {
            vehicleVerification = await damageDetectionService.verifySameVehicle(preUrls, imageUrls);
            vehicleVerification.comparedAt = new Date();
        } catch (e) {
            console.warn('[inspection] verify-same-vehicle failed:', e?.message || e);
            vehicleVerification = {
                verdict: 'uncertain',
                error: e?.message || String(e),
                comparedAt: new Date()
            };
        }
    }

    const preRentalDamages = toPlainDetections(booking.damageDetection?.preRentalDetections);
    const comparison = damageDetectionService.compareDamages(preRentalDamages, allDamages);

    if (!booking.inspection) booking.inspection = {};
    booking.inspection.postRental = {
        images: imageEntries.length
            ? imageEntries
            : imageUrls.map((url) => ({
                  url,
                  uploadedBy: actorId
              })),
        mileage: parseInt(mileage, 10) || 0,
        fuelLevel: Math.min(100, Math.max(0, parseInt(fuelLevel, 10) || 0)),
        notes: notes || '',
        completedAt: new Date(),
        completedBy: actorId
    };

    if (!booking.damageDetection) booking.damageDetection = {};
    booking.damageDetection.postRentalDetections = allDamages.map(toStoredDetection);
    booking.damageDetection.comparison = {
        summary: comparison.summary,
        comparedAt: comparison.comparedAt,
        newDamages: comparison.newDamages,
        existingDamages: comparison.existingDamages,
        possiblyRepaired: comparison.possiblyRepaired
    };
    booking.damageDetection.damages = (comparison.newDamages || []).map(toDamageSchemaRow);
    booking.damageDetection.humanReadableDamages = (comparison.newDamages || []).map(humanizeDamage);
    let humanReadableSummary = comparison.summary?.hasNewDamage
        ? `AI comparison found ${comparison.summary.newDamagesCount} new damage area(s) in post-rental photos.`
        : 'AI comparison did not find new damage in post-rental photos.';
    if (vehicleVerification?.verdict === 'likely_different') {
        humanReadableSummary +=
            ' AI suggests return photos may show a different vehicle; manual review recommended.';
    } else if (vehicleVerification?.verdict === 'uncertain') {
        humanReadableSummary += ' AI could not confidently confirm the same vehicle across photo sets.';
    }
    booking.damageDetection.humanReadableSummary = humanReadableSummary;
    booking.damageDetection.vehicleVerification = vehicleVerification;
    booking.damageDetection.completed = true;

    // Persisting is handled by the caller (providerBooking.completeBooking),
    // which updates booking.status and other fields in a single save. Avoid
    // double-save here to prevent Mongoose version conflicts under load.
    return { comparison, imageUrls, allDamages, rejectedImages, vehicleVerification };
}

/**
 * Notify customer and owner that damage comparison is ready.
 */
async function notifyDamageReportReady(booking) {
    const bid = booking._id;
    const customerId = booking.customer;
    const ownerId = booking.owner;

    const notifs = [
        {
            recipient: { id: customerId, model: 'User' },
            type: 'damage_report_ready',
            title: 'Damage report ready',
            message: 'Your host submitted return photos. Review the damage comparison in your booking.',
            relatedEntity: { entityType: 'booking', entityId: bid }
        },
        {
            recipient: { id: ownerId, model: 'ServiceProvider' },
            type: 'damage_report_ready',
            title: 'Damage report ready',
            message: 'Return inspection and AI comparison were saved for your booking.',
            relatedEntity: { entityType: 'booking', entityId: bid }
        }
    ];
    await Notification.create(notifs);
}

module.exports = {
    applyPreRentalFromFiles,
    applyPostRentalFromFiles,
    notifyDamageReportReady,
    toPlainDetections,
    INSPECTION_IMAGES_REJECTED
};
