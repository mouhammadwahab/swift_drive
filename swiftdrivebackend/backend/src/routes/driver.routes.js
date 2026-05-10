/**
 * DRIVER ROUTES — provider-protected CRUD for showroom-managed drivers.
 *
 * Base URL: /api/service-providers/drivers
 *
 * NOTE: Mounted in app.js BEFORE the broader /api/service-providers router so
 * Express 5 routes the nested paths correctly (same pattern used for
 * `/api/service-providers/vehicles` and `/api/service-providers/bookings`).
 */

const express = require('express');
const multer = require('multer');

const {
    listMyDrivers,
    createDriver,
    getDriver,
    updateDriver,
    setDriverStatus,
    deleteDriver,
    listDriverReviews
} = require('../controllers/driver.controller');
const { protectServiceProvider } = require('../middlewares/auth');
const { handleUploadError } = require('../middlewares/upload');

const router = express.Router();

const photoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ok = /image\/(jpeg|jpg|png|gif|webp)/i.test(file.mimetype);
        if (!ok) return cb(new Error('Only image files (jpeg, jpg, png, gif, webp) are allowed!'));
        cb(null, true);
    }
}).single('photo');

router.use(protectServiceProvider);

router.get('/', listMyDrivers);
router.post('/', photoUpload, handleUploadError, createDriver);
router.get('/:id', getDriver);
router.put('/:id', photoUpload, handleUploadError, updateDriver);
router.patch('/:id/status', setDriverStatus);
router.delete('/:id', deleteDriver);
router.get('/:id/reviews', listDriverReviews);

module.exports = router;
