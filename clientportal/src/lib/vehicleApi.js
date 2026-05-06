import apiClient from './apiClient';

const baseURL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:6000/api';

/**
 * VEHICLE API UTILITIES
 */

export const vehicleAPI = {
    // ==================== CUSTOMER - BROWSE VEHICLES ====================

    /**
     * Get all approved vehicles (public - no auth required)
     */
    browseVehicles: async (params = {}) => {
        try {
            const response = await fetch(`${baseURL}/vehicles/browse`, {
                params,
                method: 'GET'
            });
            return response;
        } catch (error) {
            console.error('Error fetching vehicles:', error);
            throw error;
        }
    },

    /**
     * Get single vehicle details (public - no auth required)
     */
    getPublicVehicleDetails: async (vehicleId) => {
        try {
            const response = await fetch(`${baseURL}/vehicles/browse/${vehicleId}`);
            return response;
        } catch (error) {
            console.error('Error fetching vehicle:', error);
            throw error;
        }
    },

    // ==================== SERVICE PROVIDER - MANAGE VEHICLES ====================

    /**
     * Add new vehicle
     */
    addVehicle: async (vehicleData, images) => {
        try {
            const formData = new FormData();
            
            // Add vehicle data
            Object.keys(vehicleData).forEach(key => {
                if (typeof vehicleData[key] === 'object') {
                    formData.append(key, JSON.stringify(vehicleData[key]));
                } else {
                    formData.append(key, vehicleData[key]);
                }
            });

            // Add images
            if (images && images.length > 0) {
                images.forEach(image => {
                    formData.append('images', image);
                });
            }

            const response = await apiClient.post('/service-providers/vehicles', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });
            return response.data;
        } catch (error) {
            console.error('Error adding vehicle:', error);
            throw error;
        }
    },

    /**
     * Get all vehicles for service provider
     */
    getMyVehicles: async (params = {}) => {
        try {
            const response = await apiClient.get('/service-providers/vehicles', { params });
            return response.data;
        } catch (error) {
            console.error('Error fetching vehicles:', error);
            throw error;
        }
    },

    /**
     * Get single vehicle details
     */
    getVehicleById: async (vehicleId) => {
        try {
            const response = await apiClient.get(`/service-providers/vehicles/${vehicleId}`);
            return response.data;
        } catch (error) {
            console.error('Error fetching vehicle:', error);
            throw error;
        }
    },

    /**
     * Update vehicle
     */
    updateVehicle: async (vehicleId, updateData) => {
        try {
            const response = await apiClient.put(`/service-providers/vehicles/${vehicleId}`, updateData);
            return response.data;
        } catch (error) {
            console.error('Error updating vehicle:', error);
            throw error;
        }
    },

    /**
     * Delete vehicle
     */
    deleteVehicle: async (vehicleId) => {
        try {
            const response = await apiClient.delete(`/service-providers/vehicles/${vehicleId}`);
            return response.data;
        } catch (error) {
            console.error('Error deleting vehicle:', error);
            throw error;
        }
    },

    /**
     * Update vehicle availability
     */
    updateAvailability: async (vehicleId, availabilityData) => {
        try {
            const response = await apiClient.patch(
                `/service-providers/vehicles/${vehicleId}/availability`,
                availabilityData
            );
            return response.data;
        } catch (error) {
            console.error('Error updating availability:', error);
            throw error;
        }
    },

    /**
     * Update vehicle pricing
     */
    updatePricing: async (vehicleId, pricingData) => {
        try {
            const response = await apiClient.patch(
                `/service-providers/vehicles/${vehicleId}/pricing`,
                pricingData
            );
            return response.data;
        } catch (error) {
            console.error('Error updating pricing:', error);
            throw error;
        }
    },

    /**
     * Add images to vehicle
     */
    addImages: async (vehicleId, images) => {
        try {
            const formData = new FormData();
            images.forEach(image => {
                formData.append('images', image);
            });

            const response = await apiClient.post(
                `/service-providers/vehicles/${vehicleId}/images`,
                formData,
                {
                    headers: {
                        'Content-Type': 'multipart/form-data'
                    }
                }
            );
            return response.data;
        } catch (error) {
            console.error('Error adding images:', error);
            throw error;
        }
    },

    /**
     * Delete image from vehicle
     */
    deleteImage: async (vehicleId, imageId) => {
        try {
            const response = await apiClient.delete(
                `/service-providers/vehicles/${vehicleId}/images/${imageId}`
            );
            return response.data;
        } catch (error) {
            console.error('Error deleting image:', error);
            throw error;
        }
    },

    /**
     * Get vehicle statistics
     */
    getVehicleStatistics: async (vehicleId) => {
        try {
            const response = await apiClient.get(
                `/service-providers/vehicles/${vehicleId}/statistics`
            );
            return response.data;
        } catch (error) {
            console.error('Error fetching statistics:', error);
            throw error;
        }
    },

    /**
     * Get fleet summary
     */
    getFleetSummary: async () => {
        try {
            const response = await apiClient.get('/service-providers/vehicles/summary');
            return response.data;
        } catch (error) {
            console.error('Error fetching fleet summary:', error);
            throw error;
        }
    },

    // ==================== ADMIN - VEHICLE APPROVAL ====================

    /**
     * Get pending vehicles for approval
     */
    getPendingVehicles: async (params = {}) => {
        try {
            const response = await apiClient.get('/admin/vehicles/pending', { params });
            return response.data;
        } catch (error) {
            console.error('Error fetching pending vehicles:', error);
            throw error;
        }
    },

    /**
     * Get vehicle approval statistics
     */
    getApprovalStatistics: async () => {
        try {
            const response = await apiClient.get('/admin/vehicles/statistics/approval');
            return response.data;
        } catch (error) {
            console.error('Error fetching statistics:', error);
            throw error;
        }
    },

    /**
     * Get vehicle details for admin review
     */
    getVehicleForReview: async (vehicleId) => {
        try {
            const response = await apiClient.get(`/admin/vehicles/${vehicleId}`);
            return response.data;
        } catch (error) {
            console.error('Error fetching vehicle:', error);
            throw error;
        }
    },

    /**
     * Approve vehicle
     */
    approveVehicle: async (vehicleId, notes = '') => {
        try {
            const response = await apiClient.patch(
                `/admin/vehicles/${vehicleId}/approve`,
                { notes }
            );
            return response.data;
        } catch (error) {
            console.error('Error approving vehicle:', error);
            throw error;
        }
    },

    /**
     * Reject vehicle
     */
    rejectVehicle: async (vehicleId, reason) => {
        try {
            const response = await apiClient.patch(
                `/admin/vehicles/${vehicleId}/reject`,
                { reason }
            );
            return response.data;
        } catch (error) {
            console.error('Error rejecting vehicle:', error);
            throw error;
        }
    }
};

export default vehicleAPI;
