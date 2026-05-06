'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from '@/components/AdminShell';

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    const load = async () => {
      const token = typeof window !== 'undefined' ? (sessionStorage.getItem('token') || sessionStorage.getItem('authToken')) : null;
      if (!token) {
        router.replace('/auth/login');
        return;
      }

      try {
        setLoading(true);
        setError('');

        const response = await fetch('/api/admin/auth/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await response.json();

        if (!response.ok) {
          throw new Error(json.message || 'Failed to load profile');
        }

        setProfile(json.data);
      } catch (err) {
        setError(err.message || 'Failed to load profile');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  return (
    <AdminShell title="Profile" activePath="/profile">
      <div className="profile-grid">
        <section className="profile-card profile-card-primary">
          <h2>
            {loading
              ? '…'
              : `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim() || '—'}
          </h2>
          <p>{profile?.email ?? '—'}</p>
          <div className="profile-meta">
            <span>Level: {profile?.adminLevel ?? '—'}</span>
            <span>Status: {profile?.isActive === true ? 'Active' : profile?.isActive === false ? 'Inactive' : '—'}</span>
          </div>
        </section>

        <section className="profile-card">
          <h3>Permissions</h3>
          <ul>
            {profile?.permissions && Object.keys(profile.permissions).length > 0
              ? Object.entries(profile.permissions).map(([key, value]) => (
                  <li key={key}>
                    {key}: {value ? 'Enabled' : 'Disabled'}
                  </li>
                ))
              : <li>—</li>}
          </ul>
        </section>

        <section className="profile-card">
          <h3>Recent Activity</h3>
          <ul>
            {profile?.recentActivities?.length
              ? profile.recentActivities.slice(0, 5).map((activity, index) => (
                  <li key={index}>
                    {activity.action ?? '—'}
                    {activity.timestamp ? ` · ${new Date(activity.timestamp).toLocaleString()}` : ''}
                  </li>
                ))
              : <li>—</li>}
          </ul>
        </section>
      </div>

      {error ? <div className="profile-error">{error}</div> : null}

      <style jsx>{`
        .profile-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }

        .profile-card {
          background: white;
          border-radius: 24px;
          padding: 24px;
          box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
          border: 1px solid rgba(226, 232, 240, 0.9);
        }

        .profile-card-primary {
          grid-column: 1 / -1;
          background: linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%);
          color: white;
        }

        .profile-meta {
          margin-top: 14px;
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          color: #dbeafe;
        }

        .profile-card ul {
          padding-left: 18px;
          line-height: 1.9;
          color: #334155;
        }

        .profile-error {
          margin-top: 16px;
          padding: 14px 16px;
          border-radius: 16px;
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }

        @media (max-width: 900px) {
          .profile-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </AdminShell>
  );
}