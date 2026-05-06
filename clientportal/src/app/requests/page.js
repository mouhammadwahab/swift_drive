'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { session } from '@/lib/session';
import './page.css';

export default function RequestVehicleListingPage() {
    const router = useRouter();
    const [tab, setTab] = useState('vehicle'); // vehicle or driver
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);
    const [myRequests, setMyRequests] = useState([]);

    // Vehicle listing form
    const [vehicleForm, setVehicleForm] = useState({
        make: '',
        model: '',
        year: new Date().getFullYear(),
        registrationNumber: '',
        category: 'Sedan',
        transmission: 'Automatic',
        fuelType: 'Petrol',
        seats: 5,
        color: '',
        mileage: '',
        pricingPerDay: '',
        pricingPerWeek: '',
        pricingPerMonth: '',
        city: '',
        address: '',
        images: []
    });

    // Driver license form
    const [licenseForm, setLicenseForm] = useState({
        licenseNumber: '',
        licenseExpiry: '',
        issueDate: '',
        licenseType: 'B',
        issueCountry: '',
        issueState: '',
        licenseFront: null,
        licenseBack: null
    });

    const baseURL = '/api';

    // Fetch my requests
    useEffect(() => {
        const fetchMyRequests = async () => {
            try {
                const token = session.getToken();
                if (!token) {
                    router.push('/login');
                    return;
                }

                const endpoint = tab === 'vehicle' 
                    ? '/requests/vehicle-listing/my-requests'
                    : '/requests/driver-license/my-requests';

                const response = await fetch(`${baseURL}${endpoint}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (response.ok) {
                    const data = await response.json();
                    setMyRequests(data.data || []);
                }
            } catch (err) {
                console.error('Failed to fetch requests:', err);
            }
        };

        fetchMyRequests();
    }, [tab, router]);

    const handleVehicleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setSuccess(null);

        try {
            const token = session.getToken();
            if (!token) {
                router.push('/login');
                return;
            }

            const payload = {
                vehicleDetails: {
                    make: vehicleForm.make,
                    model: vehicleForm.model,
                    year: parseInt(vehicleForm.year),
                    registrationNumber: vehicleForm.registrationNumber,
                    category: vehicleForm.category,
                    transmission: vehicleForm.transmission,
                    fuelType: vehicleForm.fuelType,
                    seats: parseInt(vehicleForm.seats),
                    color: vehicleForm.color,
                    mileage: vehicleForm.mileage ? parseInt(vehicleForm.mileage) : null
                },
                pricingPerDay: parseFloat(vehicleForm.pricingPerDay),
                pricingPerWeek: vehicleForm.pricingPerWeek ? parseFloat(vehicleForm.pricingPerWeek) : null,
                pricingPerMonth: vehicleForm.pricingPerMonth ? parseFloat(vehicleForm.pricingPerMonth) : null,
                location: {
                    city: vehicleForm.city,
                    address: vehicleForm.address
                },
                images: vehicleForm.images
            };

            const response = await fetch(`${baseURL}/requests/vehicle-listing`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Failed to submit request');
            }

            setSuccess(data.message);
            setVehicleForm({
                make: '', model: '', year: new Date().getFullYear(), registrationNumber: '',
                category: 'Sedan', transmission: 'Automatic', fuelType: 'Petrol', seats: 5,
                color: '', mileage: '', pricingPerDay: '', pricingPerWeek: '', pricingPerMonth: '',
                city: '', address: '', images: []
            });

            // Refresh requests list
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleLicenseSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setSuccess(null);

        try {
            const token = session.getToken();
            if (!token) {
                router.push('/login');
                return;
            }

            const payload = {
                licenseNumber: licenseForm.licenseNumber,
                licenseExpiry: licenseForm.licenseExpiry,
                issueDate: licenseForm.issueDate,
                licenseType: licenseForm.licenseType,
                issueCountry: licenseForm.issueCountry,
                issueState: licenseForm.issueState,
                licenseImage: {
                    front: licenseForm.licenseFront,
                    back: licenseForm.licenseBack
                }
            };

            const response = await fetch(`${baseURL}/requests/driver-license`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Failed to submit request');
            }

            setSuccess(data.message);
            setLicenseForm({
                licenseNumber: '', licenseExpiry: '', issueDate: '', licenseType: 'B',
                issueCountry: '', issueState: '', licenseFront: null, licenseBack: null
            });

            // Refresh requests list
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const getStatusBadge = (status) => {
        const badges = {
            pending: { text: '⏳ Pending', color: '#ff9800' },
            approved: { text: '✅ Approved', color: '#4caf50' },
            rejected: { text: '❌ Rejected', color: '#f44336' }
        };
        return badges[status] || badges.pending;
    };

    return (
        <div className="request-container">
            <div className="request-header">
                <h1>Request Management</h1>
                <p>Submit your vehicle listing or driver license for approval</p>
            </div>

            {/* Tabs */}
            <div className="request-tabs">
                <button 
                    className={`tab-btn ${tab === 'vehicle' ? 'active' : ''}`}
                    onClick={() => setTab('vehicle')}
                >
                    🚗 Vehicle Listing Request
                </button>
                <button 
                    className={`tab-btn ${tab === 'driver' ? 'active' : ''}`}
                    onClick={() => setTab('driver')}
                >
                    📋 Driver License Request
                </button>
            </div>

            {/* Messages */}
            {success && <div className="alert alert-success">{success}</div>}
            {error && <div className="alert alert-error">{error}</div>}

            <div className="request-content">
                {/* Vehicle Listing Request Form */}
                {tab === 'vehicle' && (
                    <div className="form-section">
                        <h2>Request Vehicle Listing</h2>
                        <form onSubmit={handleVehicleSubmit} className="vehicle-form">
                            <div className="form-group">
                                <label>Make *</label>
                                <input 
                                    type="text" 
                                    required
                                    value={vehicleForm.make}
                                    onChange={(e) => setVehicleForm({...vehicleForm, make: e.target.value})}
                                    placeholder="e.g., Toyota"
                                />
                            </div>

                            <div className="form-group">
                                <label>Model *</label>
                                <input 
                                    type="text" 
                                    required
                                    value={vehicleForm.model}
                                    onChange={(e) => setVehicleForm({...vehicleForm, model: e.target.value})}
                                    placeholder="e.g., Corolla"
                                />
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Year *</label>
                                    <input 
                                        type="number" 
                                        required
                                        value={vehicleForm.year}
                                        onChange={(e) => setVehicleForm({...vehicleForm, year: e.target.value})}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Registration Number *</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={vehicleForm.registrationNumber}
                                        onChange={(e) => setVehicleForm({...vehicleForm, registrationNumber: e.target.value})}
                                        placeholder="e.g., ABC-1234"
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Category *</label>
                                    <select 
                                        required
                                        value={vehicleForm.category}
                                        onChange={(e) => setVehicleForm({...vehicleForm, category: e.target.value})}
                                    >
                                        <option>Sedan</option>
                                        <option>SUV</option>
                                        <option>Hatchback</option>
                                        <option>Luxury</option>
                                        <option>Sports</option>
                                        <option>Van</option>
                                        <option>Truck</option>
                                        <option>Electric</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label>Transmission *</label>
                                    <select 
                                        required
                                        value={vehicleForm.transmission}
                                        onChange={(e) => setVehicleForm({...vehicleForm, transmission: e.target.value})}
                                    >
                                        <option>Automatic</option>
                                        <option>Manual</option>
                                    </select>
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Fuel Type *</label>
                                    <select 
                                        required
                                        value={vehicleForm.fuelType}
                                        onChange={(e) => setVehicleForm({...vehicleForm, fuelType: e.target.value})}
                                    >
                                        <option>Petrol</option>
                                        <option>Diesel</option>
                                        <option>Hybrid</option>
                                        <option>Electric</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label>Seats *</label>
                                    <input 
                                        type="number" 
                                        required
                                        min="1"
                                        max="12"
                                        value={vehicleForm.seats}
                                        onChange={(e) => setVehicleForm({...vehicleForm, seats: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Color</label>
                                    <input 
                                        type="text" 
                                        value={vehicleForm.color}
                                        onChange={(e) => setVehicleForm({...vehicleForm, color: e.target.value})}
                                        placeholder="e.g., Black"
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Mileage (km)</label>
                                    <input 
                                        type="number" 
                                        value={vehicleForm.mileage}
                                        onChange={(e) => setVehicleForm({...vehicleForm, mileage: e.target.value})}
                                        placeholder="Current mileage"
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Price Per Day (₹) *</label>
                                <input 
                                    type="number" 
                                    required
                                    step="0.01"
                                    value={vehicleForm.pricingPerDay}
                                    onChange={(e) => setVehicleForm({...vehicleForm, pricingPerDay: e.target.value})}
                                    placeholder="e.g., 1000"
                                />
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Price Per Week (₹)</label>
                                    <input 
                                        type="number" 
                                        step="0.01"
                                        value={vehicleForm.pricingPerWeek}
                                        onChange={(e) => setVehicleForm({...vehicleForm, pricingPerWeek: e.target.value})}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Price Per Month (₹)</label>
                                    <input 
                                        type="number" 
                                        step="0.01"
                                        value={vehicleForm.pricingPerMonth}
                                        onChange={(e) => setVehicleForm({...vehicleForm, pricingPerMonth: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>City *</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={vehicleForm.city}
                                        onChange={(e) => setVehicleForm({...vehicleForm, city: e.target.value})}
                                        placeholder="e.g., New York"
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Address *</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={vehicleForm.address}
                                        onChange={(e) => setVehicleForm({...vehicleForm, address: e.target.value})}
                                        placeholder="Street address"
                                    />
                                </div>
                            </div>

                            <button type="submit" className="btn-submit" disabled={loading}>
                                {loading ? 'Submitting...' : 'Submit Vehicle Request'}
                            </button>
                        </form>
                    </div>
                )}

                {/* Driver License Request Form */}
                {tab === 'driver' && (
                    <div className="form-section">
                        <h2>Request Driver License Verification</h2>
                        <form onSubmit={handleLicenseSubmit} className="license-form">
                            <div className="form-row">
                                <div className="form-group">
                                    <label>License Number *</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={licenseForm.licenseNumber}
                                        onChange={(e) => setLicenseForm({...licenseForm, licenseNumber: e.target.value})}
                                        placeholder="e.g., DL0123456"
                                    />
                                </div>
                                <div className="form-group">
                                    <label>License Type *</label>
                                    <select 
                                        required
                                        value={licenseForm.licenseType}
                                        onChange={(e) => setLicenseForm({...licenseForm, licenseType: e.target.value})}
                                    >
                                        <option>A</option>
                                        <option>B</option>
                                        <option>C</option>
                                        <option>D</option>
                                        <option>E</option>
                                    </select>
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Issue Date *</label>
                                    <input 
                                        type="date" 
                                        required
                                        value={licenseForm.issueDate}
                                        onChange={(e) => setLicenseForm({...licenseForm, issueDate: e.target.value})}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Expiry Date *</label>
                                    <input 
                                        type="date" 
                                        required
                                        value={licenseForm.licenseExpiry}
                                        onChange={(e) => setLicenseForm({...licenseForm, licenseExpiry: e.target.value})}
                                    />
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Issue Country *</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={licenseForm.issueCountry}
                                        onChange={(e) => setLicenseForm({...licenseForm, issueCountry: e.target.value})}
                                        placeholder="e.g., USA"
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Issue State/Province</label>
                                    <input 
                                        type="text" 
                                        value={licenseForm.issueState}
                                        onChange={(e) => setLicenseForm({...licenseForm, issueState: e.target.value})}
                                        placeholder="e.g., California"
                                    />
                                </div>
                            </div>

                            <button type="submit" className="btn-submit" disabled={loading}>
                                {loading ? 'Submitting...' : 'Submit License Request'}
                            </button>
                        </form>
                    </div>
                )}

                {/* My Requests */}
                <div className="my-requests-section">
                    <h2>Your {tab === 'vehicle' ? 'Vehicle Listing' : 'Driver License'} Requests</h2>
                    {myRequests.length === 0 ? (
                        <p className="no-requests">No requests submitted yet</p>
                    ) : (
                        <div className="requests-list">
                            {myRequests.map((request) => (
                                <div key={request._id} className="request-card">
                                    <div className="request-header-card">
                                        <h3>
                                            {tab === 'vehicle' 
                                                ? `${request.vehicleDetails.year} ${request.vehicleDetails.make} ${request.vehicleDetails.model}`
                                                : `License: ${request.licenseNumber}`
                                            }
                                        </h3>
                                        <span 
                                            className="status-badge"
                                            style={{ backgroundColor: getStatusBadge(request.status).color }}
                                        >
                                            {getStatusBadge(request.status).text}
                                        </span>
                                    </div>
                                    <div className="request-details">
                                        <p><strong>Submitted:</strong> {new Date(request.createdAt).toLocaleDateString()}</p>
                                        {request.status === 'rejected' && (
                                            <p className="rejection-reason">
                                                <strong>Rejection Reason:</strong> {request.rejectionReason}
                                            </p>
                                        )}
                                        {request.status === 'approved' && (
                                            <p className="approved-date">
                                                <strong>Approved on:</strong> {new Date(request.approvedAt).toLocaleDateString()}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
