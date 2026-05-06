'use client';

import { useState, useEffect } from 'react';
import './page.css';

export default function BrowseVehiclesPage() {
    const [vehicles, setVehicles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [selectedVehicle, setSelectedVehicle] = useState(null);
    const [filters, setFilters] = useState({
        category: '',
        city: '',
        minPrice: '',
        maxPrice: '',
        search: ''
    });
    const [viewMode, setViewMode] = useState('grid'); // grid or list
    const [error, setError] = useState(null);

    // Fetch vehicles (baseURL is constant, don't include in dependency array)
    useEffect(() => {
        const fetchVehicles = async () => {
            try {
                setLoading(true);
                setError(null);
                const params = new URLSearchParams({
                    page: currentPage,
                    limit: 12,
                    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''))
                });

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

                const response = await fetch(`/api/vehicles/browse?${params}`, {
                    signal: controller.signal
                });
                clearTimeout(timeoutId);
                
                if (!response.ok) {
                    throw new Error(`Failed to fetch: ${response.status}`);
                }

                const data = await response.json();
                setVehicles(data.data?.vehicles || []);
                setTotalPages(data.data?.pagination?.totalPages || 1);
            } catch (error) {
                console.error('Failed to fetch vehicles:', error);
                if (error.name === 'AbortError') {
                    setError('Request timed out. Please try again.');
                } else {
                    setError(error.message || 'Failed to load vehicles');
                }
                setVehicles([]);
                setTotalPages(1);
            } finally {
                setLoading(false);
            }
        };

        fetchVehicles();
    }, [currentPage, filters]);

    // If no vehicles from backend, allow loading dev sample vehicles
    const loadDevSamples = async () => {
        try {
            setLoading(true);
            const res = await fetch('/api/dev/sample-vehicles');
            if (!res.ok) throw new Error('Failed to load dev samples');
            const json = await res.json();
            setVehicles(json.data?.vehicles || []);
            setTotalPages(1);
        } catch (err) {
            console.error('Failed to load dev samples:', err);
            setError('Failed to load sample vehicles');
        } finally {
            setLoading(false);
        }
    };

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters({
            ...filters,
            [name]: value
        });
        setCurrentPage(1);
    };

    const handleBooking = (vehicle) => {
        // Navigate to booking page
        window.location.href = `/bookings/create?vehicleId=${vehicle._id}`;
    };

    return (
        <div className="browse-vehicles-container">
            {/* Header */}
            <div className="browse-header">
                <h1>Find Your Perfect Vehicle</h1>
                <p>Browse available vehicles and book your next ride</p>
            </div>

            {/* Filters */}
            <div className="filters-panel">
                <div className="filter-group">
                    <label>Search</label>
                    <input
                        type="text"
                        name="search"
                        placeholder="Search by make, model..."
                        value={filters.search}
                        onChange={handleFilterChange}
                    />
                </div>

                <div className="filter-group">
                    <label>Category</label>
                    <select
                        name="category"
                        value={filters.category}
                        onChange={handleFilterChange}
                    >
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

                <div className="filter-group">
                    <label>City</label>
                    <input
                        type="text"
                        name="city"
                        placeholder="Enter city..."
                        value={filters.city}
                        onChange={handleFilterChange}
                    />
                </div>

                <div className="filter-group">
                    <label>Price Range (per day)</label>
                    <div className="price-range">
                        <input
                            type="number"
                            name="minPrice"
                            placeholder="Min"
                            value={filters.minPrice}
                            onChange={handleFilterChange}
                            min="0"
                        />
                        <span>-</span>
                        <input
                            type="number"
                            name="maxPrice"
                            placeholder="Max"
                            value={filters.maxPrice}
                            onChange={handleFilterChange}
                            min="0"
                        />
                    </div>
                </div>

                <button className="btn-clear-filters" onClick={() => {
                    setFilters({
                        category: '',
                        city: '',
                        minPrice: '',
                        maxPrice: '',
                        search: ''
                    });
                    setCurrentPage(1);
                }}>
                    Clear Filters
                </button>
            </div>

            {/* View Mode Toggle */}
            <div className="view-controls">
                <button
                    className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                    onClick={() => setViewMode('grid')}
                >
                    ⊞ Grid
                </button>
                <button
                    className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
                    onClick={() => setViewMode('list')}
                >
                    ≡ List
                </button>
            </div>

            {/* Vehicles Display */}
            <div className={`vehicles-display ${viewMode}`}>
                {error && (
                    <div className="error-message">
                        <p>⚠️ {error}</p>
                    </div>
                )}
                {loading ? (
                    <div className="loading-container">
                        <div className="spinner"></div>
                        <p>Loading vehicles...</p>
                    </div>
                ) : vehicles.length === 0 ? (
                    <div className="no-results">
                        <p>No vehicles found matching your criteria</p>
                        <p className="text-muted">Try adjusting your filters</p>
                    </div>
                ) : (
                    <>
                        {viewMode === 'grid' ? (
                            <div className="grid-view">
                                {vehicles.map(vehicle => (
                                    <div key={vehicle._id} className="vehicle-card">
                                        <div className="vehicle-image-container">
                                                    {vehicle.images?.[0]?.url ? (
                                                        <img
                                                            src={vehicle.images[0].url}
                                                            alt={`${vehicle.make || ''} ${vehicle.model || ''}`}
                                                        />
                                                    ) : (
                                                        <div className="no-image">No Image</div>
                                                    )}
                                            <div className="vehicle-rating">
                                                        <span className="stars">★ {Number(vehicle.rating?.average ?? 0).toFixed(1)}</span>
                                                        <span className="reviews">({vehicle.rating?.totalReviews ?? 0} reviews)</span>
                                            </div>
                                        </div>

                                        <div className="vehicle-info">
                                            <h3>{vehicle.make || ''} {vehicle.model || ''}</h3>
                                            <p className="year-category">{vehicle.year || ''} • {vehicle.category || ''}</p>

                                            <div className="specs">
                                                <span title={vehicle.specifications?.transmission || ''}>
                                                    {vehicle.specifications?.transmission === 'automatic' ? '⚙️ Auto' : '⚙️ Manual'}
                                                </span>
                                                <span title={vehicle.specifications?.fuelType || ''}>
                                                    ⛽ {vehicle.specifications?.fuelType || ''}
                                                </span>
                                                <span title="Seating">
                                                    👥 {vehicle.specifications?.seatingCapacity ?? '-'}
                                                </span>
                                            </div>

                                            <div className="location">
                                                📍 {vehicle.location?.city || ''}{vehicle.location?.country ? ', ' + vehicle.location.country : ''}
                                            </div>

                                            <div className="provider-info">
                                                <span>Provided by: {vehicle.owner?.companyName || 'Provider'}</span>
                                                {vehicle.owner?.marketplace?.badges?.includes('verified') && (
                                                    <span className="verified-badge">✓ Verified</span>
                                                )}
                                            </div>

                                            <div className="pricing-section">
                                                <div className="price">
                                                    <span className="amount">${vehicle.pricing?.perDay ?? 0}</span>
                                                    <span className="period">/day</span>
                                                </div>
                                                <button
                                                    className="btn-book"
                                                    onClick={() => handleBooking(vehicle)}
                                                >
                                                    Book Now
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="list-view">
                                {vehicles.map(vehicle => (
                                    <div key={vehicle._id} className="list-item">
                                        <div className="list-image">
                                            {vehicle.images?.[0]?.url ? (
                                                <img
                                                    src={vehicle.images[0].url}
                                                    alt={`${vehicle.make || ''} ${vehicle.model || ''}`}
                                                />
                                            ) : (
                                                <div className="no-image-list">No Image</div>
                                            )}
                                        </div>

                                        <div className="list-details">
                                            <div className="list-header">
                                                <h3>{vehicle.make || ''} {vehicle.model || ''}</h3>
                                                <div className="list-rating">
                                                    <span className="stars">★ {Number(vehicle.rating?.average ?? 0).toFixed(1)}</span>
                                                    <span className="reviews">({vehicle.rating?.totalReviews ?? 0})</span>
                                                </div>
                                            </div>

                                            <div className="list-meta">
                                                <span>{vehicle.year || ''}</span>
                                                <span>•</span>
                                                <span>{vehicle.category || ''}</span>
                                                <span>•</span>
                                                <span>{vehicle.specifications?.seatingCapacity ?? '-'} seats</span>
                                            </div>

                                            <div className="list-specs">
                                                <span>{vehicle.specifications?.transmission || ''}</span>
                                                <span>{vehicle.specifications?.fuelType || ''}</span>
                                                <span>{vehicle.location?.city || ''}{vehicle.location?.country ? ', ' + vehicle.location.country : ''}</span>
                                            </div>

                                            <div className="list-provider">
                                                <span>{vehicle.owner?.companyName || 'Provider'}</span>
                                                {vehicle.owner?.marketplace?.badges?.includes('verified') && (
                                                    <span className="verified-badge">✓ Verified</span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="list-pricing">
                                            <div className="price-amount">${vehicle.pricing?.perDay ?? 0}</div>
                                            <div className="price-period">per day</div>
                                            <button
                                                className="btn-book-list"
                                                onClick={() => handleBooking(vehicle)}
                                            >
                                                Book
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Pagination */}
                        <div className="pagination">
                            <button
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                            >
                                ← Previous
                            </button>
                            <div className="page-indicator">
                                <span>Page {currentPage} of {totalPages}</span>
                                <select
                                    value={currentPage}
                                    onChange={(e) => setCurrentPage(parseInt(e.target.value))}
                                >
                                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                                        <option key={p} value={p}>
                                            Page {p}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <button
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                            >
                                Next →
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
