'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AdminShell } from '@/components/AdminShell';
import './page.css';

const VEHICLE_APPROVAL_THUMB_MAX = 6;

/**
 * @param {unknown} images
 * @returns {string[]}
 */
function getOrderedVehicleImageUrls(images) {
    if (!Array.isArray(images) || images.length === 0) return [];
    const withUrl = images.filter(
        (img) => img && typeof img.url === 'string' && img.url.trim().length > 0
    );
    const primary = withUrl.filter((img) => img.isPrimary === true);
    const rest = withUrl.filter((img) => img.isPrimary !== true);
    return [...primary, ...rest].map((img) => img.url.trim());
}

export default function RequestsPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [requestType, setRequestType] = useState('all');
    const [showroomRequests, setShowroomRequests] = useState([]);
    const [vehicleRequests, setVehicleRequests] = useState([]);
    const [driverRequests, setDriverRequests] = useState([]);
    const [statistics, setStatistics] = useState({});
    const [fetchError, setFetchError] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [approvalInProgress, setApprovalInProgress] = useState(false);
    const [showRejectModal, setShowRejectModal] = useState(false);
    const [rejectRequestId, setRejectRequestId] = useState(null);
    const [rejectKind, setRejectKind] = useState('vehicle');
    const [deletingKey, setDeletingKey] = useState(null);

    const baseURL = '/api';

    const fetchRequests = async () => {
        try {
            setLoading(true);
            setFetchError(null);
            const token = typeof window !== 'undefined' ? (sessionStorage.getItem('authToken') || sessionStorage.getItem('token')) : null;

            if (!token) {
                router.replace('/auth/login');
                return;
            }

            const response = await fetch(`${baseURL}/admin/pending-requests`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
            });

            const rawText = await response.text();
            let data;
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch {
                throw new Error(`Invalid response from server (${response.status}).`);
            }

            if (!response.ok) {
                const msg = data.message || data.error || rawText || `HTTP ${response.status}`;
                throw new Error(typeof msg === 'string' ? msg : `Failed to fetch requests (${response.status})`);
            }

            const payload = data.data;
            if (!payload || typeof payload !== 'object') {
                throw new Error(data.message || 'API returned no data object.');
            }

            setShowroomRequests(Array.isArray(payload.showroomRequests) ? payload.showroomRequests : []);
            setVehicleRequests(Array.isArray(payload.vehicleRequests) ? payload.vehicleRequests : []);
            setDriverRequests(Array.isArray(payload.driverRequests) ? payload.driverRequests : []);
            setStatistics(payload.statistics && typeof payload.statistics === 'object' ? payload.statistics : {});
        } catch (error) {
            console.error('Error fetching requests:', error);
            setFetchError(error.message || 'Unknown error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, [router]);

    const handleApproveVehicle = async (requestId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');

            const response = await fetch(`${baseURL}/admin/vehicles/${requestId}/approve`, {
                method: 'PATCH',
                headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) throw new Error('Failed to approve');

            await fetchRequests();
        } catch (error) {
            console.error('Error approving request:', error);
        } finally {
            setApprovalInProgress(false);
        }
    };

    const handleRejectVehicle = async (requestId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');

            const response = await fetch(`${baseURL}/admin/vehicles/${requestId}/reject`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ rejectionReason: rejectReason }),
            });

            if (!response.ok) throw new Error('Failed to reject');

            await fetchRequests();
            setShowRejectModal(false);
            setRejectReason('');
        } catch (error) {
            console.error('Error rejecting request:', error);
        } finally {
            setApprovalInProgress(false);
        }
    };

    const handleApproveDriver = async (requestId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');

            const response = await fetch(`${baseURL}/admin/drivers/${requestId}/approve`, {
                method: 'PATCH',
                headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) throw new Error('Failed to approve driver');

            await fetchRequests();
        } catch (error) {
            console.error('Error approving driver:', error);
        } finally {
            setApprovalInProgress(false);
        }
    };

    const handleRejectDriver = async (requestId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');

            const response = await fetch(`${baseURL}/admin/drivers/${requestId}/reject`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ rejectionReason: rejectReason }),
            });

            if (!response.ok) throw new Error('Failed to reject driver');

            await fetchRequests();
            setShowRejectModal(false);
            setRejectReason('');
        } catch (error) {
            console.error('Error rejecting driver:', error);
        } finally {
            setApprovalInProgress(false);
        }
    };

    const openRejectModal = (requestId, kind = 'vehicle') => {
        setRejectRequestId(requestId);
        setRejectKind(kind);
        setShowRejectModal(true);
    };

    const handleApproveShowroom = async (spId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');
            const response = await fetch(`${baseURL}/admin/service-providers/${spId}/verify`, {
                method: 'PUT',
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!response.ok) {
                const j = await response.json().catch(() => ({}));
                throw new Error(j.message || 'Failed to verify showroom');
            }
            await fetchRequests();
        } catch (error) {
            console.error('Error verifying showroom:', error);
        } finally {
            setApprovalInProgress(false);
        }
    };

    const handleRejectShowroom = async (spId) => {
        try {
            setApprovalInProgress(true);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');
            const response = await fetch(`${baseURL}/admin/service-providers/${spId}/reject`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ reason: rejectReason }),
            });
            if (!response.ok) {
                const j = await response.json().catch(() => ({}));
                throw new Error(j.message || 'Failed to reject showroom');
            }
            await fetchRequests();
            setShowRejectModal(false);
            setRejectReason('');
        } catch (error) {
            console.error('Error rejecting showroom:', error);
            toast.error(error.message || 'Failed to reject showroom');
        } finally {
            setApprovalInProgress(false);
        }
    };

    const submitReject = () => {
        if (!rejectRequestId) return;
        if (rejectKind === 'showroom') {
            handleRejectShowroom(rejectRequestId);
        } else if (rejectKind === 'driver') {
            handleRejectDriver(rejectRequestId);
        } else {
            handleRejectVehicle(rejectRequestId);
        }
    };

    const handleDeleteVehicleListing = async (requestId, label) => {
        if (
            !window.confirm(
                `Permanently delete vehicle listing "${label}"? Allowed only when there are no bookings for this vehicle.`
            )
        ) {
            return;
        }
        try {
            setDeletingKey(`v:${requestId}`);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');
            const response = await fetch(`${baseURL}/admin/vehicles/${requestId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            const json = await response.json().catch(() => ({}));
            if (!response.ok) {
                toast.error(json.message || json.error || 'Delete failed');
                return;
            }
            await fetchRequests();
        } catch (error) {
            console.error('Delete vehicle listing:', error);
            toast.error(error.message || 'Delete failed');
        } finally {
            setDeletingKey(null);
        }
    };

    const handleDeleteShowroomRecord = async (spId, name) => {
        if (
            !window.confirm(
                `Permanently delete showroom "${name}"? This removes the account and its vehicles (if none have bookings). Cannot be undone.`
            )
        ) {
            return;
        }
        try {
            setDeletingKey(`s:${spId}`);
            const token = sessionStorage.getItem('authToken') || sessionStorage.getItem('token');
            const response = await fetch(`${baseURL}/admin/service-providers/${spId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            const json = await response.json().catch(() => ({}));
            if (!response.ok) {
                toast.error(json.message || json.error || 'Delete failed');
                return;
            }
            await fetchRequests();
        } catch (error) {
            console.error('Delete showroom:', error);
            toast.error(error.message || 'Delete failed');
        } finally {
            setDeletingKey(null);
        }
    };

    if (loading) {
        return <div className="requests-page"><div className="loader">Loading...</div></div>;
    }

    if (fetchError) {
        return (
            <div className="requests-page">
                <div className="page-header">
                    <h1>Pending Requests</h1>
                </div>
                <div className="error-block">
                    <p style={{ color: '#b00020' }}>Failed to load requests: {fetchError}</p>
                    <button onClick={() => fetchRequests()}>Retry</button>
                </div>
            </div>
        );
    }

    return (
        <AdminShell title="Pending Requests" activePath="/requests">
            <div className="requests-page">
                <div className="page-header">
                    <h1>Pending Requests</h1>
                </div>

                <div className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-value" style={{ color: '#7c3aed' }}>{statistics.totalShowroom ?? showroomRequests.length}</div>
                        <div className="stat-label">Showroom verifications</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value" style={{ color: '#2196f3' }}>{statistics.totalVehicle || 0}</div>
                        <div className="stat-label">Vehicle listings</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value" style={{ color: '#0d9488' }}>{statistics.totalDriver ?? driverRequests.length}</div>
                        <div className="stat-label">Drivers</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-value" style={{ color: '#f44336' }}>{statistics.total || 0}</div>
                        <div className="stat-label">Total pending</div>
                    </div>
                </div>

                <div className="filter-tabs">
                    <button
                        type="button"
                        className={`filter-btn ${requestType === 'all' ? 'active' : ''}`}
                        onClick={() => setRequestType('all')}
                    >
                        All Requests
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${requestType === 'showroom' ? 'active' : ''}`}
                        onClick={() => setRequestType('showroom')}
                    >
                        Showrooms
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${requestType === 'vehicle' ? 'active' : ''}`}
                        onClick={() => setRequestType('vehicle')}
                    >
                        Vehicle Listings
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${requestType === 'driver' ? 'active' : ''}`}
                        onClick={() => setRequestType('driver')}
                    >
                        Drivers
                    </button>
                </div>

                <div className="requests-container">
                    {(() => {
                        const noS = showroomRequests.length === 0;
                        const noV = vehicleRequests.length === 0;
                        const noD = driverRequests.length === 0;
                        const showEmpty =
                            (requestType === 'all' && noS && noV && noD) ||
                            (requestType === 'showroom' && noS) ||
                            (requestType === 'vehicle' && noV) ||
                            (requestType === 'driver' && noD);
                        return showEmpty;
                    })() ? (
                        <div className="no-requests">
                            <p>No pending requests.</p>
                        </div>
                    ) : (
                        <>
                            {(requestType === 'all' || requestType === 'showroom') && showroomRequests.length > 0 && (
                                <div className="requests-section">
                                    <h2>Showroom verifications ({showroomRequests.length})</h2>
                                    <div className="requests-grid">
                                        {showroomRequests.map((req) => (
                                            <div key={String(req._id)} className="request-card">
                                                <div className="card-header">
                                                    <h3>{req.companyName || '—'}</h3>
                                                    <span className="category-badge">{req.businessType || '—'}</span>
                                                </div>
                                                <div className="card-body">
                                                    <p><strong>Owner:</strong> {req.ownerName?.firstName || ''} {req.ownerName?.lastName || ''}</p>
                                                    <p><strong>Email:</strong> {req.email || '—'}</p>
                                                    <p><strong>Phone:</strong> {req.phone?.primary || '—'}</p>
                                                    <p><strong>City:</strong> {req.businessAddress?.city || '—'}</p>
                                                    <p><strong>License #:</strong> {req.registration?.businessLicenseNumber || '—'}</p>
                                                    <p><strong>Verification:</strong> {req.verification?.status ?? '—'}</p>
                                                    <p><strong>Submitted:</strong> {req.verification?.submittedAt ? new Date(req.verification.submittedAt).toLocaleString() : '—'}</p>
                                                </div>
                                                <div className="card-actions">
                                                    <button
                                                        type="button"
                                                        className="btn-approve"
                                                        onClick={() => handleApproveShowroom(req._id)}
                                                        disabled={approvalInProgress}
                                                    >
                                                        Approve showroom
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-reject"
                                                        onClick={() => openRejectModal(req._id, 'showroom')}
                                                        disabled={approvalInProgress}
                                                    >
                                                        Reject
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-delete-record"
                                                        disabled={approvalInProgress || deletingKey === `s:${req._id}`}
                                                        onClick={() =>
                                                            handleDeleteShowroomRecord(
                                                                req._id,
                                                                req.companyName || req.email || 'showroom'
                                                            )
                                                        }
                                                    >
                                                        {deletingKey === `s:${req._id}` ? 'Deleting…' : 'Delete showroom'}
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {(requestType === 'all' || requestType === 'driver') && driverRequests.length > 0 && (
                                <div className="requests-section">
                                    <h2>Driver approvals ({driverRequests.length})</h2>
                                    <div className="requests-grid">
                                        {driverRequests.map((d) => {
                                            const thumb = d.photo && typeof d.photo.url === 'string' ? d.photo.url.trim() : '';
                                            const prov = d.serviceProviderId;
                                            const ownerLine = prov
                                                ? [prov.ownerName?.firstName, prov.ownerName?.lastName].filter(Boolean).join(' ').trim() ||
                                                  prov.companyName ||
                                                  prov.email
                                                : '—';
                                            return (
                                                <div key={String(d._id)} className="request-card">
                                                    <div className="card-header">
                                                        <h3>{[d.firstName, d.lastName].filter(Boolean).join(' ').trim() || 'Driver'}</h3>
                                                        <span className="category-badge">{d.status || '—'}</span>
                                                    </div>
                                                    {thumb ? (
                                                        <div className="vehicle-photo-strip" role="group" aria-label="Driver photo">
                                                            <div className="vehicle-photo-thumb-wrap">
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img src={thumb} alt="" className="vehicle-photo-thumb" loading="lazy" />
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <p className="vehicle-photo-empty">No photo on file</p>
                                                    )}
                                                    <div className="card-body">
                                                        <p><strong>Phone:</strong> {d.phone || '—'}</p>
                                                        <p><strong>Email:</strong> {d.email || '—'}</p>
                                                        <p><strong>License:</strong> {d.licenseNumber || '—'}</p>
                                                        <p><strong>Showroom:</strong> {ownerLine}</p>
                                                    </div>
                                                    <div className="card-actions">
                                                        <button
                                                            type="button"
                                                            className="btn-approve"
                                                            onClick={() => handleApproveDriver(d._id)}
                                                            disabled={approvalInProgress}
                                                        >
                                                            Approve
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn-reject"
                                                            onClick={() => openRejectModal(d._id, 'driver')}
                                                            disabled={approvalInProgress}
                                                        >
                                                            Reject
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {(requestType === 'all' || requestType === 'vehicle') && vehicleRequests.length > 0 && (
                                <div className="requests-section">
                                    <h2>Vehicle Listing Requests ({vehicleRequests.length})</h2>
                                    <div className="requests-grid">
                                        {vehicleRequests.map((request) => {
                                            const imageUrls = getOrderedVehicleImageUrls(request.images);
                                            const visibleUrls = imageUrls.slice(0, VEHICLE_APPROVAL_THUMB_MAX);
                                            const moreCount = imageUrls.length - visibleUrls.length;
                                            return (
                                            <div key={request._id} className="request-card">
                                                <div className="card-header">
                                                    <h3>{request.vehicleDetails.year} {request.vehicleDetails.make} {request.vehicleDetails.model}</h3>
                                                    <span className="category-badge">{request.vehicleDetails.category}</span>
                                                </div>
                                                {visibleUrls.length > 0 ? (
                                                    <div className="vehicle-photo-strip" role="group" aria-label="Vehicle photos">
                                                        {visibleUrls.map((url, idx) => (
                                                            <div key={`${url}-${idx}`} className="vehicle-photo-thumb-wrap">
                                                                {/* eslint-disable-next-line @next/next/no-img-element -- remote Cloudinary URLs */}
                                                                <img src={url} alt="" className="vehicle-photo-thumb" loading="lazy" />
                                                            </div>
                                                        ))}
                                                        {moreCount > 0 ? (
                                                            <div className="vehicle-photo-more" title={`${moreCount} more photo${moreCount === 1 ? '' : 's'}`}>
                                                                +{moreCount}
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                ) : (
                                                    <p className="vehicle-photo-empty">No photos on file</p>
                                                )}
                                                <div className="card-body">
                                                    <p><strong>Registration:</strong> {request.vehicleDetails.registrationNumber}</p>
                                                    <p><strong>Provider:</strong> {[request.serviceProviderId?.firstName, request.serviceProviderId?.lastName].filter(Boolean).join(' ') || '—'}</p>
                                                    <p><strong>Email:</strong> {request.serviceProviderId?.email ?? '—'}</p>
                                                    <p><strong>Daily Rate:</strong> {request.pricingPerDay != null ? String(request.pricingPerDay) : '—'}</p>
                                                    <p><strong>Location:</strong> {request.location?.city ?? '—'}</p>
                                                </div>
                                                <div className="card-actions">
                                                    <button
                                                        className="btn-approve"
                                                        onClick={() => handleApproveVehicle(request._id)}
                                                        disabled={approvalInProgress}
                                                    >
                                                        Approve
                                                    </button>
                                                    <button
                                                        className="btn-reject"
                                                        onClick={() => openRejectModal(request._id, 'vehicle')}
                                                        disabled={approvalInProgress}
                                                    >
                                                        Reject
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-delete-record"
                                                        disabled={
                                                            approvalInProgress || deletingKey === `v:${request._id}`
                                                        }
                                                        onClick={() =>
                                                            handleDeleteVehicleListing(
                                                                request._id,
                                                                `${request.vehicleDetails?.year || ''} ${request.vehicleDetails?.make || ''} ${request.vehicleDetails?.model || ''}`.trim() ||
                                                                    request.vehicleDetails?.registrationNumber ||
                                                                    'listing'
                                                            )
                                                        }
                                                    >
                                                        {deletingKey === `v:${request._id}`
                                                            ? 'Deleting…'
                                                            : 'Delete listing'}
                                                    </button>
                                                </div>
                                            </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                        </>
                    )}
                </div>

                {showRejectModal && (
                    <div className="modal-overlay" onClick={() => setShowRejectModal(false)}>
                        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                            <h2>
                                {rejectKind === 'showroom'
                                    ? 'Reject showroom'
                                    : rejectKind === 'driver'
                                      ? 'Reject driver'
                                      : 'Reject vehicle listing'}
                            </h2>
                            <p>Reason (required):</p>
                            <textarea
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                rows={5}
                            />
                            <div className="modal-actions">
                                <button type="button" className="btn-cancel" onClick={() => setShowRejectModal(false)}>
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="btn-submit-reject"
                                    onClick={() => submitReject()}
                                    disabled={!rejectReason.trim() || approvalInProgress}
                                >
                                    {approvalInProgress ? 'Processing...' : 'Reject'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </AdminShell>
    );
}
