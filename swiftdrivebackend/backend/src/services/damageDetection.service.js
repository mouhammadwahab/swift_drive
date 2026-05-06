const axios = require('axios');
const FormData = require('form-data');
const PDFDocument = require('pdfkit');

let sharp;
try {
    // Optional native dependency: converts WebP/HEIC/etc. to JPEG for PDFKit.
    sharp = require('sharp');
} catch {
    sharp = null;
}

/**
 * Normalize arbitrary image bytes to JPEG for PDFKit (JPEG/PNG only).
 * @param {Buffer|null} buf
 * @returns {Promise<Buffer|null>}
 */
async function bufferForPdfKit(buf) {
    if (!buf || !Buffer.isBuffer(buf)) return null;
    if (sharp) {
        try {
            return await sharp(buf).jpeg({ quality: 88 }).toBuffer();
        } catch {
            /* fall through */
        }
    }
    return buf;
}

// AI Service Configuration (ai-fyp defaults to port 5001; exposes POST /analyze)
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:5001';

/**
 * Normalize FastAPI/Flask 422 body into { code, message, validation }.
 * @param {import('axios').AxiosError} err
 * @returns {{ code: string, message: string, validation: unknown }}
 */
const parseAiRejectionDetail = (err) => {
    const data = err.response?.data;
    // Flask ai-fyp returns { code, message, validation } at top level
    if (data && typeof data === 'object' && !Array.isArray(data) && data.code && data.message) {
        return {
            code: String(data.code),
            message: String(data.message),
            validation: data.validation ?? null
        };
    }
    const detail = data?.detail;
    if (typeof detail === 'string') {
        return { code: 'rejected', message: detail, validation: null };
    }
    if (Array.isArray(detail) && detail.length > 0) {
        const msg = detail.map((x) => x.msg || JSON.stringify(x)).join('; ');
        return { code: 'validation_error', message: msg, validation: null };
    }
    if (detail && typeof detail === 'object') {
        return {
            code: detail.code || 'rejected',
            message: detail.message || 'Image rejected.',
            validation: detail.validation ?? null
        };
    }
    return { code: 'rejected', message: err.message || 'Image rejected.', validation: null };
};

/**
 * Set-level same-vehicle check (ai-fyp POST /verify-same-vehicle).
 * @param {string[]} beforeUrls
 * @param {string[]} afterUrls
 * @returns {Promise<Object>}
 */
const verifySameVehicle = async (beforeUrls, afterUrls) => {
    const { data } = await axios.post(
        `${AI_SERVICE_URL}/verify-same-vehicle`,
        { before_images: beforeUrls || [], after_images: afterUrls || [] },
        {
            headers: { 'Content-Type': 'application/json' },
            timeout: 120000
        }
    );
    return data;
};

/**
 * Flat bbox [x1,y1,x2,y2] from a detection (supports ai-fyp flat bbox or legacy nested [[...]]).
 * @param {Object} detection
 * @returns {number[]|null}
 */
const getBBoxFlat = (detection) => {
    if (!detection || detection.bbox == null) return null;
    const b = detection.bbox;
    if (Array.isArray(b) && b.length >= 4 && typeof b[0] === 'number') {
        return [b[0], b[1], b[2], b[3]];
    }
    if (Array.isArray(b) && b.length > 0 && Array.isArray(b[0]) && b[0].length >= 4) {
        const inner = b[0];
        return [inner[0], inner[1], inner[2], inner[3]];
    }
    return null;
};

/**
 * Ensure detection uses flat bbox [x1,y1,x2,y2] for storage and comparison.
 * @param {Object} det
 * @returns {Object}
 */
const normalizeDetection = (det) => {
    if (!det || typeof det !== 'object') return det;
    const flat = getBBoxFlat(det);
    if (!flat) return { ...det };
    return { ...det, bbox: flat };
};

/**
 * Send image to AI service for damage detection (ai-fyp: POST /analyze; optional legacy /detect).
 * @param {Buffer} imageBuffer - Image buffer from multer
 * @param {string} filename - Original filename
 * @returns {Promise<Object>}
 */
const detectDamage = async (imageBuffer, filename = 'image.jpg') => {
    const form = new FormData();
    form.append('image', imageBuffer, {
        filename: filename,
        contentType: 'image/jpeg'
    });
    const headers = { ...form.getHeaders() };

    const postAnalyze = () =>
        axios.post(`${AI_SERVICE_URL}/analyze`, form, {
            headers,
            timeout: 30000
        });

    try {
        const response = await postAnalyze();
        return {
            success: true,
            detections: response.data,
            processedAt: new Date()
        };
    } catch (firstErr) {
        const status = firstErr.response?.status;
        if (status === 422) {
            const rejection = parseAiRejectionDetail(firstErr);
            return {
                success: false,
                rejection,
                detections: [],
                processedAt: new Date()
            };
        }
        if (status !== 404) {
            console.error('AI Detection Error:', firstErr.message);
            return {
                success: false,
                error: firstErr.message,
                detections: []
            };
        }
        // Legacy alias
        try {
            const form2 = new FormData();
            form2.append('image', imageBuffer, {
                filename: filename,
                contentType: 'image/jpeg'
            });
            const response = await axios.post(`${AI_SERVICE_URL}/detect`, form2, {
                headers: { ...form2.getHeaders() },
                timeout: 30000
            });
            return {
                success: true,
                detections: response.data,
                processedAt: new Date()
            };
        } catch (error) {
            console.error('AI Detection Error:', error.message);
            return {
                success: false,
                error: error.message,
                detections: []
            };
        }
    }
};

/**
 * Detect damage from image URL (Cloudinary)
 * @param {string} imageUrl - URL of the image
 * @returns {Promise<Object>} - Detection results
 */
const detectDamageFromUrl = async (imageUrl) => {
    try {
        const imageResponse = await axios.get(imageUrl, {
            responseType: 'arraybuffer',
            timeout: 15000
        });

        const imageBuffer = Buffer.from(imageResponse.data);
        return await detectDamage(imageBuffer, 'image.jpg');
    } catch (error) {
        console.error('Error fetching image from URL:', error.message);
        return {
            success: false,
            error: error.message,
            detections: []
        };
    }
};

/**
 * Compare pre-rental and post-rental damage detections
 * @param {Array} preRentalDetections - Detections from before rental
 * @param {Array} postRentalDetections - Detections from after rental
 * @returns {Object} - Comparison results with new damages
 */
const compareDamages = (preRentalDetections, postRentalDetections) => {
    const LOCATION_THRESHOLD = 50;
    const CONFIDENCE_THRESHOLD = 0.5;

    const pre = (preRentalDetections || []).map((d) => normalizeDetection(d));
    const post = (postRentalDetections || []).map((d) => normalizeDetection(d));

    const preFiltered = pre.filter((d) => (d.confidence ?? 0) >= CONFIDENCE_THRESHOLD);
    const postFiltered = post.filter((d) => (d.confidence ?? 0) >= CONFIDENCE_THRESHOLD);

    const newDamages = [];
    const matchedDamages = [];
    const unchangedDamages = [];

    postFiltered.forEach((postDamage) => {
        const postBbox = getBBoxFlat(postDamage);
        if (!postBbox) {
            newDamages.push({
                ...postDamage,
                status: 'new',
                severity: calculateSeverity(postDamage)
            });
            return;
        }
        const postCenter = {
            x: (postBbox[0] + postBbox[2]) / 2,
            y: (postBbox[1] + postBbox[3]) / 2
        };

        let isNew = true;
        let bestMatch = null;
        let minDistance = Infinity;

        preFiltered.forEach((preDamage) => {
            const preBbox = getBBoxFlat(preDamage);
            if (!preBbox) return;
            const preCenter = {
                x: (preBbox[0] + preBbox[2]) / 2,
                y: (preBbox[1] + preBbox[3]) / 2
            };

            const distance = Math.sqrt(
                Math.pow(postCenter.x - preCenter.x, 2) + Math.pow(postCenter.y - preCenter.y, 2)
            );

            if (postDamage.class === preDamage.class && distance < LOCATION_THRESHOLD) {
                isNew = false;
                if (distance < minDistance) {
                    minDistance = distance;
                    bestMatch = preDamage;
                }
            }
        });

        if (isNew) {
            newDamages.push({
                ...postDamage,
                status: 'new',
                severity: calculateSeverity(postDamage)
            });
        } else {
            matchedDamages.push({
                current: postDamage,
                previous: bestMatch,
                status: 'existing'
            });
        }
    });

    preFiltered.forEach((preDamage) => {
        const preBbox = getBBoxFlat(preDamage);
        if (!preBbox) return;
        const preCenter = {
            x: (preBbox[0] + preBbox[2]) / 2,
            y: (preBbox[1] + preBbox[3]) / 2
        };

        const wasMatched = matchedDamages.some((m) => {
            const prev = m.previous;
            const mBbox = getBBoxFlat(prev);
            if (!mBbox) return false;
            const mCenter = {
                x: (mBbox[0] + mBbox[2]) / 2,
                y: (mBbox[1] + mBbox[3]) / 2
            };
            return Math.abs(preCenter.x - mCenter.x) < 10 && Math.abs(preCenter.y - mCenter.y) < 10;
        });

        if (!wasMatched) {
            unchangedDamages.push({
                ...preDamage,
                status: 'possibly_repaired'
            });
        }
    });

    return {
        summary: {
            totalPreRental: preFiltered.length,
            totalPostRental: postFiltered.length,
            newDamagesCount: newDamages.length,
            existingDamagesCount: matchedDamages.length,
            hasNewDamage: newDamages.length > 0
        },
        newDamages,
        existingDamages: matchedDamages,
        possiblyRepaired: unchangedDamages,
        comparedAt: new Date()
    };
};

/**
 * Forward comparison to ai-fyp POST /compare (IoU + center-distance matching).
 * @param {Array} beforeDetections
 * @param {Array} afterDetections
 * @returns {Promise<Object>}
 */
const compareViaAiService = async (beforeDetections, afterDetections) => {
    const body = {
        before_detections: beforeDetections || [],
        after_detections: afterDetections || []
    };
    const { data } = await axios.post(`${AI_SERVICE_URL}/compare`, body, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000
    });
    return data;
};

/**
 * Calculate severity based on detection properties
 * @param {Object} detection - Detection object
 * @returns {string} - Severity level
 */
const calculateSeverity = (detection) => {
    const className = String(detection.class || '').toLowerCase();

    if (className.includes('major') || className.includes('severe')) return 'severe';
    if (className.includes('medium')) return 'major';
    if (className.includes('minor')) return 'moderate';

    const bbox = getBBoxFlat(detection);
    if (!bbox) return 'minor';
    const area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]);
    const confidence = detection.confidence ?? 0;

    if (area > 50000 || confidence > 0.9) return 'severe';
    if (area > 20000 || confidence > 0.8) return 'major';
    if (area > 5000 || confidence > 0.6) return 'moderate';
    return 'minor';
};

/**
 * Map YOLO class names to our damage types
 * @param {string} className - YOLO detected class name
 * @returns {string} - Mapped damage type
 */
const mapDamageType = (className) => {
    const lowerClass = className.toLowerCase();

    if (lowerClass.includes('scratch')) return 'scratch';
    if (lowerClass.includes('dent')) return 'dent';
    if (lowerClass.includes('crack')) return 'crack';
    if (lowerClass.includes('windscreen') || lowerClass.includes('windshield')) return 'crack';
    if (
        lowerClass.includes('headlight') ||
        lowerClass.includes('taillight') ||
        lowerClass.includes('backlight') ||
        lowerClass.includes('signlight')
    )
        return 'broken_part';
    if (lowerClass.includes('mirror')) return 'broken_part';
    if (lowerClass.includes('numberplate')) return 'other';
    if (lowerClass.includes('paint')) return 'paint_damage';
    if (lowerClass.includes('bumper')) return 'dent';
    if (lowerClass.includes('fender')) return 'dent';
    if (lowerClass.includes('bonnet') || lowerClass.includes('hood')) return 'dent';
    if (lowerClass.includes('door')) return 'dent';
    if (lowerClass.includes('roof')) return 'dent';
    if (lowerClass.includes('pillar')) return 'dent';
    if (lowerClass.includes('panel')) return 'dent';
    if (lowerClass.includes('quarterpanel')) return 'dent';
    if (lowerClass.includes('running')) return 'dent';

    return 'other';
};

/**
 * Extract location from class name (from trained model)
 * @param {string} className - YOLO detected class name
 * @returns {string} - Extracted location
 */
const extractLocationFromClassName = (className) => {
    const lowerClass = className.toLowerCase();

    if (lowerClass.includes('front-bumper')) return 'front_bumper';
    if (lowerClass.includes('rear-bumper')) return 'rear_bumper';
    if (lowerClass.includes('front-fender')) return 'fender_left';
    if (lowerClass.includes('rear-fender')) return 'fender_right';
    if (lowerClass.includes('bonnet') || lowerClass.includes('hood')) return 'hood';
    if (lowerClass.includes('roof')) return 'roof';
    if (lowerClass.includes('door')) return 'door_left';
    if (lowerClass.includes('windscreen') || lowerClass.includes('front-windscreen')) return 'windshield';
    if (lowerClass.includes('rear-windscreen')) return 'rear_window';
    if (lowerClass.includes('headlight')) return 'headlight';
    if (lowerClass.includes('taillight')) return 'taillight';
    if (lowerClass.includes('backlight')) return 'taillight';
    if (lowerClass.includes('mirror')) return 'side_mirror';
    if (lowerClass.includes('pillar')) return 'other';
    if (lowerClass.includes('quarterpanel')) return 'fender_right';
    if (lowerClass.includes('running')) return 'other';
    if (lowerClass.includes('fender')) return 'fender_left';
    if (lowerClass.includes('panel')) return 'other';

    return 'other';
};

/**
 * Estimate location based on bounding box position
 * @param {Array} bbox - Bounding box [x1, y1, x2, y2]
 * @param {number} imageWidth - Image width
 * @param {number} imageHeight - Image height
 * @returns {string} - Estimated location
 */
const estimateLocation = (bbox, imageWidth = 640, imageHeight = 480) => {
    const centerX = (bbox[0] + bbox[2]) / 2;
    const centerY = (bbox[1] + bbox[3]) / 2;

    const xRatio = centerX / imageWidth;
    const yRatio = centerY / imageHeight;

    if (yRatio < 0.3) {
        if (xRatio < 0.3) return 'fender_left';
        if (xRatio > 0.7) return 'fender_right';
        return 'hood';
    }
    if (yRatio > 0.7) {
        if (xRatio < 0.5) return 'rear_bumper';
        return 'rear_bumper';
    }
    if (xRatio < 0.3) return 'door_left';
    if (xRatio > 0.7) return 'door_right';
    return 'other';
};

/**
 * Estimate repair cost based on damage type and severity
 * @param {string} damageType - Type of damage
 * @param {string} severity - Severity level
 * @returns {Object} - Cost estimate {min, max, currency}
 */
const estimateRepairCost = (damageType, severity) => {
    const baseCosts = {
        scratch: { minor: [50, 150], moderate: [150, 400], major: [400, 800], severe: [800, 1500] },
        dent: { minor: [100, 250], moderate: [250, 600], major: [600, 1200], severe: [1200, 2500] },
        crack: { minor: [75, 200], moderate: [200, 500], major: [500, 1000], severe: [1000, 2000] },
        paint_damage: { minor: [100, 300], moderate: [300, 700], major: [700, 1500], severe: [1500, 3000] },
        broken_part: { minor: [150, 400], moderate: [400, 1000], major: [1000, 2500], severe: [2500, 5000] },
        other: { minor: [50, 200], moderate: [200, 500], major: [500, 1000], severe: [1000, 2000] }
    };

    const typeKey = baseCosts[damageType] ? damageType : 'other';
    const severityKey = baseCosts[typeKey][severity] ? severity : 'moderate';
    const [min, max] = baseCosts[typeKey][severityKey];

    return { min, max, currency: 'PKR' };
};

/**
 * Check if AI service is healthy
 * @returns {Promise<boolean>}
 */
const checkAIServiceHealth = async () => {
    try {
        const response = await axios.get(`${AI_SERVICE_URL}/health`, { timeout: 5000 });
        return response.status === 200;
    } catch (error) {
        try {
            await axios.get(AI_SERVICE_URL, { timeout: 5000 });
            return true;
        } catch {
            return false;
        }
    }
};

/**
 * Health payload for GET /api/damage/health
 */
const checkHealth = async () => {
    const reachable = await checkAIServiceHealth();
    return {
        ok: reachable,
        aiServiceUrl: AI_SERVICE_URL
    };
};

/**
 * Extract raw detection objects from various AI response shapes (ai-fyp /analyze, legacy /detect).
 * @param {unknown} raw
 * @returns {Object[]}
 */
const extractDetectionListFromRaw = (raw) => {
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    } else if (raw && Array.isArray(raw.detections)) {
        list = raw.detections;
    } else if (raw && Array.isArray(raw.data)) {
        list = raw.data;
    } else if (raw && typeof raw === 'object') {
        // ai-fyp wrapper { detections, annotated_image, inference_ms } — never treat whole body as one detection
        if (raw.annotated_image != null || raw.inference_ms != null) {
            list = [];
        } else {
            list = [raw];
        }
    }
    return list.filter((d) => d && typeof d === 'object');
};

/**
 * Parse ai-fyp POST /analyze body: { detections, annotated_image (base64 PNG), inference_ms }.
 * @param {unknown} raw - response.data from axios
 * @returns {{ rawList: Object[], annotatedPngBuffer: Buffer|null, inferenceMs: number|null, validation: Object|null }}
 */
const parseAnalyzePayload = (raw) => {
    let inferenceMs = null;
    let validation = null;
    let container = raw;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        if (typeof raw.inference_ms === 'number') inferenceMs = raw.inference_ms;
        else if (raw.inferenceMs != null && !Number.isNaN(Number(raw.inferenceMs))) {
            inferenceMs = Number(raw.inferenceMs);
        }
        if (raw.validation && typeof raw.validation === 'object') {
            validation = raw.validation;
        }
    }
    const rawList = extractDetectionListFromRaw(container);
    let annotatedPngBuffer = null;
    if (container && typeof container === 'object' && !Array.isArray(container) && container.annotated_image) {
        try {
            let b64 = String(container.annotated_image).trim();
            const marker = 'base64,';
            const idx = b64.indexOf(marker);
            if (idx >= 0) b64 = b64.slice(idx + marker.length);
            if (b64) annotatedPngBuffer = Buffer.from(b64, 'base64');
        } catch (e) {
            console.warn('annotated_image base64 decode failed:', e?.message || e);
        }
    }
    return { rawList, annotatedPngBuffer, inferenceMs, validation };
};

/**
 * Same as detectFromBuffer plus optional PNG overlay from ai-fyp (for Cloudinary persistence).
 * @returns {Promise<{ detections: Object[], annotatedPngBuffer: Buffer|null, inferenceMs: number|null, validation: Object|null, rejected: boolean, rejection: Object|null, aiError?: string }>}
 */
const detectFromBufferWithAnnotated = async (imageBuffer, filename = 'image.jpg') => {
    const result = await detectDamage(imageBuffer, filename);
    if (!result.success) {
        if (result.rejection) {
            return {
                detections: [],
                annotatedPngBuffer: null,
                inferenceMs: null,
                validation: result.rejection.validation ?? null,
                rejected: true,
                rejection: result.rejection
            };
        }
        return {
            detections: [],
            annotatedPngBuffer: null,
            inferenceMs: null,
            validation: null,
            rejected: false,
            rejection: null,
            aiError: result.error
        };
    }
    const { rawList, annotatedPngBuffer, inferenceMs, validation } = parseAnalyzePayload(result.detections);
    const detections = rawList.map((d) => normalizeDetection(d));
    return {
        detections,
        annotatedPngBuffer,
        inferenceMs,
        validation: validation || null,
        rejected: false,
        rejection: null
    };
};

/**
 * Normalize AI response into a flat array of detections with flat bbox.
 */
const detectFromBuffer = async (imageBuffer, filename = 'image.jpg') => {
    const { detections } = await detectFromBufferWithAnnotated(imageBuffer, filename);
    return detections;
};

/**
 * Human-readable PDF report for GET /api/damage/report/:bookingId
 */
const generatePDFReport = async (booking, damageDetection, vehicle) => {
    const preImages = (booking?.inspection?.preRental?.images || [])
        .map((x) => x?.annotatedUrl || x?.url)
        .filter(Boolean);
    const postImages = (booking?.inspection?.postRental?.images || [])
        .map((x) => x?.annotatedUrl || x?.url)
        .filter(Boolean);
    const narrativeList = damageDetection?.humanReadableDamages || [];
    const summary =
        damageDetection?.humanReadableSummary ||
        (damageDetection?.comparison?.summary?.hasNewDamage
            ? `AI comparison found ${damageDetection.comparison.summary.newDamagesCount || 0} new damage area(s).`
            : 'AI comparison did not find new damage.');

    const fetchImageBuffer = async (url) => {
        try {
            const resp = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 });
            return Buffer.from(resp.data);
        } catch {
            return null;
        }
    };

    const drawPhotoSection = async (doc, title, urls) => {
        doc.moveDown();
        doc.fontSize(14).text(title, { underline: true });
        if (!urls.length) {
            doc.moveDown(0.3);
            doc.fontSize(11).text('No photos available.');
            return;
        }
        for (let i = 0; i < Math.min(urls.length, 4); i++) {
            const buf = await fetchImageBuffer(urls[i]);
            doc.moveDown(0.4);
            doc.fontSize(10).text(`${title.replace(' photos', '')} ${i + 1}`);
            if (!buf) {
                doc.fontSize(10).text('Image could not be loaded.');
                continue;
            }
            try {
                const pdfBuf = await bufferForPdfKit(buf);
                if (!pdfBuf) {
                    doc.fontSize(10).text('Image could not be processed for PDF.');
                    continue;
                }
                doc.image(pdfBuf, { fit: [240, 160] });
            } catch {
                doc.fontSize(10).text('Image format not supported for PDF rendering.');
            }
        }
    };

    return new Promise(async (resolve, reject) => {
        try {
            const doc = new PDFDocument({ margin: 50 });
            const chunks = [];
            doc.on('data', (c) => chunks.push(c));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            doc.fontSize(18).text('Swift Drive — Damage report', { underline: true });
            doc.moveDown(0.5);
            doc.fontSize(11).text(`Booking ID: ${booking?._id || '-'}`);
            if (vehicle) {
                const label =
                    vehicle.make && vehicle.model
                        ? `${vehicle.make} ${vehicle.model}`
                        : vehicle.name || vehicle.registrationNumber || '';
                if (label) doc.text(`Vehicle: ${label}`);
            }
            doc.text(`Generated: ${new Date().toLocaleString()}`);

            doc.moveDown();
            doc.fontSize(14).text('Summary', { underline: true });
            doc.moveDown(0.3);
            doc.fontSize(11).text(summary);

            doc.moveDown();
            doc.fontSize(14).text('Findings', { underline: true });
            doc.moveDown(0.3);
            if (!narrativeList.length) {
                doc.fontSize(11).text('No new damage found in comparison.');
            } else {
                narrativeList.forEach((line, idx) => {
                    doc.fontSize(11).text(`${idx + 1}. ${line}`);
                });
            }

            await drawPhotoSection(doc, 'Pre-rental photos', preImages);
            await drawPhotoSection(doc, 'Post-rental photos', postImages);

            doc.moveDown();
            doc.fontSize(9).text('AI-assisted inspection report. This report is intended for operational review.');
            doc.end();
        } catch (e) {
            reject(e);
        }
    });
};

module.exports = {
    detectDamage,
    detectFromBuffer,
    detectFromBufferWithAnnotated,
    detectDamageFromUrl,
    verifySameVehicle,
    parseAiRejectionDetail,
    compareDamages,
    compareViaAiService,
    calculateSeverity,
    mapDamageType,
    extractLocationFromClassName,
    estimateLocation,
    estimateRepairCost,
    checkAIServiceHealth,
    checkHealth,
    generatePDFReport,
    getBBoxFlat,
    normalizeDetection
};
