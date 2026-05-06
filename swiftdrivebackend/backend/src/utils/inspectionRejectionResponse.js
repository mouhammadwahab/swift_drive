/**
 * User-facing copy for AI inspection image rejections (422).
 * JSON uses camelCase for mobile clients.
 */

const CODE_META = {
    no_vehicle: {
        title: 'Vehicle not clear enough',
        summary:
            'We could not confirm a car, truck, bus, or motorcycle in this photo. Please retake it so the vehicle is easy to see.',
        hints: [
            'Step back and include most of the vehicle in the frame.',
            'Use daylight or steady indoor lighting; avoid dark or backlit shots.',
            'Avoid shots that are only sky, ground, interior, or extreme close-ups of small parts.'
        ],
        perFileMessage:
            'This image does not show a clear vehicle. Include more of the car in frame with good lighting.'
    },
    blank_image: {
        title: 'Image too dark or empty',
        summary:
            'This photo looks almost uniform or too dark, so we cannot use it for inspection. Please take a brighter, clearer picture.',
        hints: [
            'Turn on more lights or move into daylight.',
            'Make sure the lens is uncovered and the scene is in focus.'
        ],
        perFileMessage: 'This photo appears blank or too dark. Retake with better lighting.'
    },
    too_blurry: {
        title: 'Photo too blurry',
        summary:
            'This image is too blurry for reliable inspection. Hold the phone steady and tap to focus before taking the picture.',
        hints: [
            'Hold still for a second after tapping the shutter.',
            'Clean the camera lens and try again.'
        ],
        perFileMessage: 'This photo is too blurry. Hold steady and focus, then retake.'
    },
    validation_error: {
        title: 'Photo could not be processed',
        summary: 'One or more photos failed validation. Please retake them and try again.',
        hints: ['Use JPEG or PNG from your camera or gallery.'],
        perFileMessage: 'This file could not be validated. Try another photo.'
    },
    rejected: {
        title: 'Photo could not be accepted',
        summary: 'This photo did not pass our checks. Please retake it.',
        hints: [],
        perFileMessage: 'This photo was not accepted. Please try again.'
    },
    unknown: {
        title: 'Photo could not be accepted',
        summary: 'This photo did not pass our checks. Please retake it.',
        hints: [],
        perFileMessage: 'This photo was not accepted. Please try again.'
    }
};

function _metaForCode(code) {
    const c = code && typeof code === 'string' ? code : 'unknown';
    return CODE_META[c] || CODE_META.unknown;
}

/**
 * @param {{ filename?: string, code?: string, message?: string, validation?: object }} raw
 */
function enrichRejectionItem(raw) {
    const code = raw.code || 'unknown';
    const meta = _metaForCode(code);
    return {
        filename: raw.filename != null ? String(raw.filename) : '',
        code,
        message: raw.message != null ? String(raw.message) : meta.perFileMessage,
        validation: raw.validation != null ? raw.validation : undefined,
        userTitle: meta.title,
        userMessage: meta.perFileMessage,
        userHint: meta.hints.length ? meta.hints[0] : undefined
    };
}

/**
 * Full 422 body for inspection routes.
 * @param {Array<{ filename?: string, code?: string, message?: string, validation?: object }>} rejectedImages
 */
function buildInspectionRejectionResponse(rejectedImages) {
    const items = (rejectedImages || []).map((r) => enrichRejectionItem(r));
    const codes = [...new Set(items.map((i) => i.code).filter(Boolean))];
    const primary = codes[0] || 'unknown';

    let title;
    let message;
    let hints;

    if (codes.length === 1 && CODE_META[codes[0]]) {
        const meta = CODE_META[codes[0]];
        title = meta.title;
        message = meta.summary;
        hints = [...meta.hints];
    } else {
        title = 'Photos need to be retaken';
        message =
            'Some of your photos could not be used for vehicle inspection. Review the list below and try again.';
        hints = [
            'Use clear, well-lit photos with the vehicle visible.',
            'Capture each angle again if needed.'
        ];
    }

    return {
        success: false,
        error: {
            type: 'INSPECTION_IMAGES_REJECTED',
            primaryIssue: primary,
            title,
            message,
            hints
        },
        message,
        rejectedImages: items
    };
}

module.exports = {
    buildInspectionRejectionResponse,
    enrichRejectionItem,
    CODE_META
};
