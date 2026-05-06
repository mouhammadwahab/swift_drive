/**
 * ========================================================
 * DAMAGE COMPARISON LOGIC - UNIT TEST
 * ========================================================
 * 
 * Run this file to test the comparison logic without 
 * needing the AI service or database
 * 
 * Usage: node tests/test-comparison-logic.js
 */

// Import the comparison function
const path = require('path');

// Simulated comparison logic (same as in damageDetection.service.js)
const compareDamages = (preRentalDetections, postRentalDetections) => {
    const LOCATION_THRESHOLD = 50; // Pixels threshold for matching damage locations
    const CONFIDENCE_THRESHOLD = 0.5; // Minimum confidence to consider a detection

    // Filter detections by confidence
    const preFiltered = preRentalDetections.filter(d => d.confidence >= CONFIDENCE_THRESHOLD);
    const postFiltered = postRentalDetections.filter(d => d.confidence >= CONFIDENCE_THRESHOLD);

    const newDamages = [];
    const matchedDamages = [];

    // Check each post-rental detection
    postFiltered.forEach(postDamage => {
        const postBbox = postDamage.bbox[0]; // [x1, y1, x2, y2]
        const postCenter = {
            x: (postBbox[0] + postBbox[2]) / 2,
            y: (postBbox[1] + postBbox[3]) / 2
        };

        let isNew = true;
        let bestMatch = null;
        let minDistance = Infinity;

        // Compare with each pre-rental detection
        preFiltered.forEach(preDamage => {
            const preBbox = preDamage.bbox[0];
            const preCenter = {
                x: (preBbox[0] + preBbox[2]) / 2,
                y: (preBbox[1] + preBbox[3]) / 2
            };

            // Calculate Euclidean distance between centers
            const distance = Math.sqrt(
                Math.pow(postCenter.x - preCenter.x, 2) +
                Math.pow(postCenter.y - preCenter.y, 2)
            );

            // Check if same class and nearby location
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
                status: 'new'
            });
        } else {
            matchedDamages.push({
                current: postDamage,
                previous: bestMatch,
                status: 'existing'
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
        existingDamages: matchedDamages
    };
};

// ============================================
// TEST SCENARIOS
// ============================================

console.log('\n🚗 DAMAGE COMPARISON LOGIC TESTS\n');
console.log('='.repeat(50));

// TEST 1: No damage before, no damage after
console.log('\n📋 TEST 1: Clean car - No damages');
const test1 = compareDamages([], []);
console.log('Pre-rental damages:', test1.summary.totalPreRental);
console.log('Post-rental damages:', test1.summary.totalPostRental);
console.log('New damages:', test1.summary.newDamagesCount);
console.log('✅ Result:', test1.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage');

// TEST 2: Damage before, same damage after (existing damage)
console.log('\n📋 TEST 2: Existing scratch - Same position before and after');
const preRental2 = [
    { class: 'car', confidence: 0.85, bbox: [[100, 100, 200, 200]] }  // scratch at position 100,100
];
const postRental2 = [
    { class: 'car', confidence: 0.82, bbox: [[105, 98, 205, 198]] }   // same scratch, slightly moved
];
const test2 = compareDamages(preRental2, postRental2);
console.log('Pre-rental damages:', test2.summary.totalPreRental);
console.log('Post-rental damages:', test2.summary.totalPostRental);
console.log('New damages:', test2.summary.newDamagesCount);
console.log('Existing damages:', test2.summary.existingDamagesCount);
console.log('✅ Result:', test2.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage (matched existing)');

// TEST 3: No damage before, new damage after
console.log('\n📋 TEST 3: New dent found on return');
const preRental3 = [];
const postRental3 = [
    { class: 'car', confidence: 0.90, bbox: [[300, 400, 450, 550]] }  // new dent
];
const test3 = compareDamages(preRental3, postRental3);
console.log('Pre-rental damages:', test3.summary.totalPreRental);
console.log('Post-rental damages:', test3.summary.totalPostRental);
console.log('New damages:', test3.summary.newDamagesCount);
console.log('✅ Result:', test3.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage');
if (test3.newDamages.length > 0) {
    console.log('   New damage details:', JSON.stringify(test3.newDamages[0], null, 2));
}

// TEST 4: Existing damage + New damage
console.log('\n📋 TEST 4: Had scratch, returned with scratch + new dent');
const preRental4 = [
    { class: 'car', confidence: 0.85, bbox: [[100, 100, 200, 200]] }  // existing scratch
];
const postRental4 = [
    { class: 'car', confidence: 0.83, bbox: [[102, 99, 202, 199]] },  // same scratch
    { class: 'car', confidence: 0.91, bbox: [[500, 300, 650, 450]] }  // NEW dent far away
];
const test4 = compareDamages(preRental4, postRental4);
console.log('Pre-rental damages:', test4.summary.totalPreRental);
console.log('Post-rental damages:', test4.summary.totalPostRental);
console.log('Existing damages matched:', test4.summary.existingDamagesCount);
console.log('New damages found:', test4.summary.newDamagesCount);
console.log('✅ Result:', test4.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage');

// TEST 5: Multiple detections
console.log('\n📋 TEST 5: Complex scenario - Multiple damages');
const preRental5 = [
    { class: 'car', confidence: 0.80, bbox: [[50, 50, 150, 150]] },    // scratch 1
    { class: 'car', confidence: 0.75, bbox: [[400, 200, 500, 300]] }   // dent 1
];
const postRental5 = [
    { class: 'car', confidence: 0.78, bbox: [[52, 48, 152, 148]] },    // same scratch 1
    { class: 'car', confidence: 0.72, bbox: [[402, 198, 502, 298]] },  // same dent 1
    { class: 'car', confidence: 0.88, bbox: [[200, 400, 350, 550]] },  // NEW crack
    { class: 'car', confidence: 0.92, bbox: [[600, 100, 700, 200]] }   // NEW scratch
];
const test5 = compareDamages(preRental5, postRental5);
console.log('Pre-rental damages:', test5.summary.totalPreRental);
console.log('Post-rental damages:', test5.summary.totalPostRental);
console.log('Existing damages matched:', test5.summary.existingDamagesCount);
console.log('New damages found:', test5.summary.newDamagesCount);
console.log('✅ Result:', test5.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage');

// TEST 6: Low confidence detections (should be filtered)
console.log('\n📋 TEST 6: Low confidence detection (filtered out)');
const preRental6 = [];
const postRental6 = [
    { class: 'car', confidence: 0.30, bbox: [[100, 100, 200, 200]] }  // low confidence - should ignore
];
const test6 = compareDamages(preRental6, postRental6);
console.log('Post-rental damages (raw):', postRental6.length);
console.log('Post-rental damages (filtered):', test6.summary.totalPostRental);
console.log('✅ Result:', test6.summary.hasNewDamage ? '⚠️ NEW DAMAGE FOUND' : '✓ No new damage (low confidence filtered)');

// Summary
console.log('\n' + '='.repeat(50));
console.log('📊 TEST SUMMARY');
console.log('='.repeat(50));
console.log(`Test 1 (Clean car):        ${!test1.summary.hasNewDamage ? '✅ PASS' : '❌ FAIL'}`);
console.log(`Test 2 (Existing damage):  ${!test2.summary.hasNewDamage ? '✅ PASS' : '❌ FAIL'}`);
console.log(`Test 3 (New damage):       ${test3.summary.hasNewDamage ? '✅ PASS' : '❌ FAIL'}`);
console.log(`Test 4 (Mixed):            ${test4.summary.hasNewDamage && test4.summary.existingDamagesCount === 1 ? '✅ PASS' : '❌ FAIL'}`);
console.log(`Test 5 (Complex):          ${test5.summary.newDamagesCount === 2 ? '✅ PASS' : '❌ FAIL'}`);
console.log(`Test 6 (Low confidence):   ${!test6.summary.hasNewDamage ? '✅ PASS' : '❌ FAIL'}`);
console.log('\n');
