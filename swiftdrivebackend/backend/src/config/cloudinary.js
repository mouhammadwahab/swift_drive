const cloudinary = require('cloudinary').v2;
const { Readable } = require('stream');

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

/**
 * Upload image to Cloudinary
 * @param {Buffer|String} file - File buffer or base64 string
 * @param {String} folder - Cloudinary folder path
 * @param {Object} options - Additional upload options
 * @returns {Promise<Object>} - Upload result with url, public_id, etc.
 */
const uploadImage = async (file, folder = 'swiftdrive', options = {}) => {
    try {
        const uploadOptions = {
            folder: folder,
            resource_type: 'image',
            allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
            transformation: [
                { width: 1200, height: 900, crop: 'limit' },
                { quality: 'auto' },
                { fetch_format: 'auto' }
            ],
            ...options
        };

        let uploadResult;

        // Handle base64 string
        if (typeof file === 'string' && file.startsWith('data:image')) {
            uploadResult = await cloudinary.uploader.upload(file, uploadOptions);
        }
        // Handle buffer
        else if (Buffer.isBuffer(file)) {
            uploadResult = await new Promise((resolve, reject) => {
                const uploadStream = cloudinary.uploader.upload_stream(
                    uploadOptions,
                    (error, result) => {
                        if (error) reject(error);
                        else resolve(result);
                    }
                );
                
                const readableStream = Readable.from(file);
                readableStream.pipe(uploadStream);
            });
        }
        // Handle file path
        else {
            uploadResult = await cloudinary.uploader.upload(file, uploadOptions);
        }

        return {
            success: true,
            url: uploadResult.secure_url,
            publicId: uploadResult.public_id,
            width: uploadResult.width,
            height: uploadResult.height,
            format: uploadResult.format,
            bytes: uploadResult.bytes
        };
    } catch (error) {
        console.error('Cloudinary upload error:', error);
        throw new Error(`Failed to upload image: ${error.message}`);
    }
};

/**
 * Upload multiple images to Cloudinary
 * @param {Array} files - Array of file buffers or base64 strings
 * @param {String} folder - Cloudinary folder path
 * @returns {Promise<Array>} - Array of upload results
 */
const uploadMultipleImages = async (files, folder = 'swiftdrive') => {
    try {
        const uploadPromises = files.map(file => uploadImage(file, folder));
        const results = await Promise.all(uploadPromises);
        return results;
    } catch (error) {
        console.error('Multiple images upload error:', error);
        throw new Error(`Failed to upload images: ${error.message}`);
    }
};

/**
 * Delete image from Cloudinary
 * @param {String} publicId - Cloudinary public_id of the image
 * @returns {Promise<Object>} - Deletion result
 */
const deleteImage = async (publicId) => {
    try {
        const result = await cloudinary.uploader.destroy(publicId);
        return {
            success: result.result === 'ok',
            result: result.result
        };
    } catch (error) {
        console.error('Cloudinary delete error:', error);
        throw new Error(`Failed to delete image: ${error.message}`);
    }
};

/**
 * Delete multiple images from Cloudinary
 * @param {Array} publicIds - Array of Cloudinary public_ids
 * @returns {Promise<Array>} - Array of deletion results
 */
const deleteMultipleImages = async (publicIds) => {
    try {
        const deletePromises = publicIds.map(publicId => deleteImage(publicId));
        const results = await Promise.all(deletePromises);
        return results;
    } catch (error) {
        console.error('Multiple images delete error:', error);
        throw new Error(`Failed to delete images: ${error.message}`);
    }
};

/**
 * Generate thumbnail URL from Cloudinary image
 * @param {String} publicId - Cloudinary public_id
 * @param {Number} width - Thumbnail width
 * @param {Number} height - Thumbnail height
 * @returns {String} - Thumbnail URL
 */
const generateThumbnail = (publicId, width = 300, height = 200) => {
    return cloudinary.url(publicId, {
        width: width,
        height: height,
        crop: 'fill',
        quality: 'auto',
        fetch_format: 'auto'
    });
};

/**
 * Upload vehicle images with proper transformations
 * @param {Array} files - Array of image files
 * @param {String} vehicleId - Vehicle ID for folder organization
 * @returns {Promise<Array>} - Array of image objects with url and thumbnail
 */
const uploadVehicleImages = async (files, vehicleId) => {
    try {
        const folder = `swiftdrive/vehicles/${vehicleId}`;
        const uploadedImages = await uploadMultipleImages(files, folder);
        
        return uploadedImages.map(image => ({
            url: image.url,
            publicId: image.publicId,
            thumbnail: generateThumbnail(image.publicId),
            width: image.width,
            height: image.height,
            uploadedAt: new Date()
        }));
    } catch (error) {
        throw new Error(`Failed to upload vehicle images: ${error.message}`);
    }
};

/**
 * Upload profile/logo images
 * @param {Buffer|String} file - Image file
 * @param {String} type - 'profile', 'logo', 'cover'
 * @param {String} userId - User/Provider ID
 * @returns {Promise<Object>} - Upload result
 */
const uploadProfileImage = async (file, type, userId) => {
    try {
        const folder = `swiftdrive/${type}s/${userId}`;
        const options = {
            transformation: [
                { width: type === 'cover' ? 1600 : 500, height: type === 'cover' ? 600 : 500, crop: 'fill' },
                { quality: 'auto' },
                { fetch_format: 'auto' }
            ]
        };
        
        return await uploadImage(file, folder, options);
    } catch (error) {
        throw new Error(`Failed to upload ${type} image: ${error.message}`);
    }
};

/**
 * Extract public_id from Cloudinary URL
 * @param {String} url - Cloudinary image URL
 * @returns {String|null} - Public ID or null
 */
const extractPublicId = (url) => {
    try {
        if (!url || typeof url !== 'string') return null;
        
        // Extract public_id from Cloudinary URL
        const matches = url.match(/\/v\d+\/(.+)\.\w+$/);
        return matches ? matches[1] : null;
    } catch (error) {
        console.error('Error extracting public_id:', error);
        return null;
    }
};

module.exports = {
    uploadImage,
    uploadMultipleImages,
    deleteImage,
    deleteMultipleImages,
    generateThumbnail,
    uploadVehicleImages,
    uploadProfileImage,
    extractPublicId,
    cloudinary
};
