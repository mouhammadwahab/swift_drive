/**
 * Unit tests for AI rejection parsing (Node 18+).
 * Run from backend/: node --test tests/damageDetection.validation.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAiRejectionDetail } = require('../src/services/damageDetection.service');

test('parseAiRejectionDetail: FastAPI-style detail object', () => {
    const err = {
        message: 'Request failed',
        response: {
            data: {
                detail: {
                    code: 'no_vehicle',
                    message: 'No vehicle detected in image.',
                    validation: { vehicle_found: false }
                }
            }
        }
    };
    const r = parseAiRejectionDetail(err);
    assert.equal(r.code, 'no_vehicle');
    assert.match(r.message, /vehicle/i);
    assert.equal(r.validation.vehicle_found, false);
});

test('parseAiRejectionDetail: Flask-style top-level code', () => {
    const err = {
        message: 'Request failed',
        response: {
            data: {
                code: 'blank_image',
                message: 'Image appears blank or too uniform.',
                validation: { blank_score: 2.0 }
            }
        }
    };
    const r = parseAiRejectionDetail(err);
    assert.equal(r.code, 'blank_image');
    assert.equal(r.validation.blank_score, 2.0);
});
