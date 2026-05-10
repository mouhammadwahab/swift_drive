'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AdminShell } from '@/components/AdminShell';
import './page.css';

/**
 * Admin view: all vehicles in the system (not service-provider fleet).
 * Uses GET /api/admin/vehicles via Next rewrite proxy.
 */
export default function AdminVehiclesPage() {
    const router = useRouter();
    const [vehicles, setVehicles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [filters, setFilters] = useState({
        approvalStatus: '',
        status: '',
        category: ''
    });
    const [deletingId, setDeletingId] = useState(null);

    useEffect(() => {
        const fetchVehicles = async () => {
            const token = sessionStorage.getItem('token') || sessionStorage.getItem('authToken');
            if (!token) {
                router.replace('/auth/login');
                return;
            }
            try {
                setLoading(true);
                const params = new URLSearchParams({
                    page: String(currentPage),
                    limit: '10',
                });
                if (filters.approvalStatus) params.set('approvalStatus', filters.approvalStatus);
                if (filters.status) params.set('status', filters.status);
                if (filters.category) params.set('category', filters.category);

                const response = await fetch(`/api/admin/vehicles?${params}`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (!response.ok) throw new Error('Failed to load vehicles');
                const json = await response.json();
                const payload = json.data;
                const data =
                    payload && typeof payload === 'object' && !Array.isArray(payload) && payload.vehicles
                        ? payload
                        : {};
                setVehicles(data.vehicles || []);
                setTotalPages(data.pagination?.totalPages || 1);
            } catch (error) {
                console.error('Failed to fetch vehicles:', error);
                setVehicles([]);
            } finally {
                setLoading(false);
            }
        };

        fetchVehicles();
    }, [currentPage, filters, router]);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters((prev) => ({ ...prev, [name]: value }));
        setCurrentPage(1);
    };

    const handleDeleteVehicle = async (vehicle) => {
        const label = `${vehicle.make || ''} ${vehicle.model || ''}`.trim() || vehicle.registrationNumber || 'vehicle';
        if (
            !window.confirm(
                `Permanently delete ${label}? This cannot be undone. Vehicles with any bookings cannot be deleted.`
            )
        ) {
            return;
        }
        const token = sessionStorage.getItem('token') || sessionStorage.getItem('authToken');
        if (!token) {
            router.replace('/auth/login');
            return;
        }
        const vid = String(vehicle._id);
        setDeletingId(vid);
        try {
            const response = await fetch(`/api/admin/vehicles/${vid}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            const json = await response.json().catch(() => ({}));
            if (!response.ok) {
                toast.error(json.message || json.error || 'Delete failed');
                return;
            }
            setVehicles((prev) => prev.filter((v) => String(v._id) !== vid));
        } catch (err) {
            toast.error(err.message || 'Delete failed');
        } finally {
            setDeletingId(null);
        }
    };

    const getApprovalColor = (status) => {
        switch (status) {
            case 'approved':
                return '#4caf50';
            case 'rejected':
                return '#f44336';
            case 'pending':
                return '#ff9800';
            default:
                return '#999';
        }
    };

    return (
        <AdminShell title="All vehicles" subtitle="Browse and remove listings when they have no bookings." activePath="/vehicles/my-vehicles">
        <div className="my-vehicles-container">
            <div className="page-header">
                <h1>All vehicles (admin)</h1>
            </div>

            <div className="filters-section">
                <div className="filter-group">
                    <label>Approval Status</label>
                    <select
                        name="approvalStatus"
                        value={filters.approvalStatus}
                        onChange={handleFilterChange}
                    >
                        <option value="">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </div>
                <div className="filter-group">
                    <label>Availability</label>
                    <select name="status" value={filters.status} onChange={handleFilterChange}>
                        <option value="">All</option>
                        <option value="available">Available</option>
                        <option value="booked">Booked</option>
                        <option value="maintenance">Maintenance</option>
                    </select>
                </div>
                <div className="filter-group">
                    <label>Category</label>
                    <select name="category" value={filters.category} onChange={handleFilterChange}>
                        <option value="">All Categories</option>
                        <option value="sedan">Sedan</option>
                        <option value="suv">SUV</option>
                        <option value="hatchback">Hatchback</option>
                        <option value="luxury">Luxury</option>
                        <option value="sports">Sports</option>
                        <option value="van">Van</option>
                        <option value="truck">Truck</option>
                        <option value="electric">Electric</option>
                    </select>
                </div>
            </div>

            <div className="vehicles-list">
                {loading ? (
                    <div className="loading">Loading vehicles...</div>
                ) : vehicles.length === 0 ? (
                    <div className="no-data">
                        <p>No vehicles match these filters.</p>
                    </div>
                ) : (
                    <>
                        <div className="vehicles-table-scroll">
                        <div className="vehicles-table">
                            <div className="table-header">
                                <div className="col-image">Image</div>
                                <div className="col-details">Vehicle</div>
                                <div className="col-approval">Approval</div>
                                <div className="col-availability">Availability</div>
                                <div className="col-pricing">Daily rate</div>
                                <div className="col-actions">Actions</div>
                            </div>

                            {vehicles.map((vehicle) => (
                                <div key={vehicle._id} className="table-row">
                                    <div className="col-image">
                                        {vehicle.images && vehicle.images[0] ? (
                                            <img
                                                src={vehicle.images[0].url}
                                                alt={`${vehicle.make} ${vehicle.model}`}
                                            />
                                        ) : (
                                            <div className="no-image">No Image</div>
                                        )}
                                    </div>

                                    <div className="col-details">
                                        <div className="vehicle-name">
                                            {vehicle.make} {vehicle.model}
                                        </div>
                                        <div className="vehicle-meta">
                                            {vehicle.year} • {vehicle.registrationNumber}
                                        </div>
                                        <div className="vehicle-category">{vehicle.category}</div>
                                        {vehicle.owner && (
                                            <div className="vehicle-meta">
                                                Showroom: {vehicle.owner.companyName || vehicle.owner.email}
                                            </div>
                                        )}
                                    </div>

                                    <div className="col-approval">
                                        <span
                                            className={`approval-badge ${vehicle.approvalStatus}`}
                                            style={{
                                                backgroundColor: getApprovalColor(vehicle.approvalStatus),
                                                color: 'white',
                                                padding: '6px 12px',
                                                borderRadius: '4px',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                textTransform: 'capitalize',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                            }}
                                        >
                                            {vehicle.approvalStatus}
                                        </span>
                                    </div>

                                    <div className="col-availability">
                                        <span className={`status-badge ${vehicle.availability?.status}`}>
                                            {vehicle.availability?.status || '—'}
                                        </span>
                                    </div>

                                    <div className="col-pricing">
                                        <span>
                                            {vehicle.pricing?.currency || ''} {vehicle.pricing?.perDay}/day
                                        </span>
                                    </div>

                                    <div className="col-actions">
                                        <button
                                            type="button"
                                            className="btn-delete-vehicle"
                                            disabled={deletingId === String(vehicle._id)}
                                            onClick={() => handleDeleteVehicle(vehicle)}
                                        >
                                            {deletingId === String(vehicle._id) ? '…' : 'Delete'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        </div>

                        <div className="pagination">
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                            >
                                Previous
                            </button>
                            <span className="page-info">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                            >
                                Next
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
        </AdminShell>
    );
}
