import React, { useState, useEffect } from 'react';
import { User, Report, Review } from '../../types';
import { ShieldCheck, Users, Package, AlertTriangle, CheckCircle, XCircle, Trash2, Ban, Eye, Star } from 'lucide-react';

interface AdminDashboardProps {
  currentUser: User;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ currentUser }) => {
  const [data, setData] = useState<{
    stats: any;
    users: User[];
    reports: Report[];
    reviews: Review[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'users' | 'reports' | 'reviews'>('users');

  const fetchAdminData = async () => {
    try {
      const res = await fetch('/api/admin/dashboard');
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('Failed to fetch admin dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleUserStatus = async (id: number, status: 'active' | 'suspended') => {
    if (window.confirm(`Are you sure you want to ${status} this user account?`)) {
      try {
        await fetch(`/api/admin/users/${id}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
        fetchAdminData();
      } catch (err) {
        console.error('Failed to update user status:', err);
      }
    }
  };

  const handleReportStatus = async (id: number, status: 'Resolved' | 'Dismissed') => {
    try {
      await fetch(`/api/admin/reports/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      fetchAdminData();
    } catch (err) {
      console.error('Failed to update report:', err);
    }
  };

  const handleDeleteReview = async (id: number) => {
    if (window.confirm('Delete this review?')) {
      try {
        await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
        fetchAdminData();
      } catch (err) {
        console.error('Failed to delete review:', err);
      }
    }
  };

  if (loading || !data) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"></div>
      </div>
    );
  }

  const { stats, users, reports, reviews } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Admin Header */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 to-emerald-900 p-8 text-white shadow-xl flex items-center justify-between">
        <div>
          <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-100">
            Secure Administrator Portal
          </span>
          <h2 className="text-3xl font-black mt-2">System Administration & Moderation</h2>
          <p className="text-slate-300 text-sm mt-1">
            Manage user accounts, investigate reports, and moderate reviews.
          </p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Farmers</span>
          <p className="text-3xl font-black text-slate-900 mt-2">{stats.totalFarmers}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Customers</span>
          <p className="text-3xl font-black text-slate-900 mt-2">{stats.totalCustomers}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Reported Products</span>
          <p className="text-3xl font-black text-rose-600 mt-2">{stats.reportedProducts}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-8">
        <button
          onClick={() => setActiveTab('users')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'users' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Manage Users ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'reports' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Product Reports ({reports.length})
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'reviews' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Review Moderation ({reviews.length})
        </button>
      </div>

      {/* USERS TAB */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-slate-900">Registered Users & Account Moderation</h3>
          <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="p-4">Name & Email</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Mobile</th>
                  <th className="p-4">Location</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 transition">
                    <td className="p-4">
                      <p className="font-bold text-slate-900">{u.full_name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${u.role === 'farmer' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-4 text-slate-600">{u.mobile_number}</td>
                    <td className="p-4 text-slate-600">{u.village_town || '-'}, {u.district || '-'}</td>
                    <td className="p-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${u.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {u.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {u.status === 'active' ? (
                        <button
                          onClick={() => handleUserStatus(u.id, 'suspended')}
                          className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition"
                        >
                          Suspend Account
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUserStatus(u.id, 'active')}
                          className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
                        >
                          Activate Account
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORTS TAB */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-slate-900">Customer Reports & Fraud Investigations</h3>
          {reports.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center border border-slate-200 shadow-sm space-y-3">
              <CheckCircle className="h-12 w-12 text-emerald-600 mx-auto" />
              <h4 className="text-lg font-bold text-slate-800">No active reports</h4>
              <p className="text-sm text-slate-500">Customer product reports will appear here for investigation.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reports.map((rep) => (
                <div key={rep.id} className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                  <div className="flex items-center space-x-4">
                    <img src={rep.image_url} alt={rep.product_name} className="h-20 w-20 rounded-2xl object-cover shadow-sm" />
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${rep.status === 'Pending' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                          {rep.status}
                        </span>
                        <span className="text-xs text-slate-400">Report #{rep.id}</span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-900">{rep.product_name}</h4>
                      <p className="text-xs text-rose-700 font-bold">Reason: {rep.reason}</p>
                      {rep.details && <p className="text-xs text-slate-600">Details: "{rep.details}"</p>}
                      <p className="text-xs text-slate-400">Farmer: {rep.farmer_name} | Reported by: {rep.customer_name}</p>
                    </div>
                  </div>

                  <div className="flex space-x-2 w-full md:w-auto">
                    <button
                      onClick={() => handleReportStatus(rep.id, 'Dismissed')}
                      className="flex-1 md:flex-initial rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                    >
                      Dismiss Report
                    </button>
                    <button
                      onClick={() => handleReportStatus(rep.id, 'Resolved')}
                      className="flex-1 md:flex-initial rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REVIEWS MODERATION TAB */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-slate-900">Moderate Customer Reviews & Ratings</h3>
          <div className="space-y-4">
            {reviews.map((r) => (
              <div key={r.id} className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm flex justify-between items-center">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-slate-900">{r.customer_name}</span>
                    <span className="text-xs text-slate-400">reviewed farmer</span>
                    <span className="font-bold text-emerald-700">{r.farmer_name}</span>
                  </div>
                  <div className="flex items-center space-x-1 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-600">"{r.comment}"</p>
                </div>
                <button
                  onClick={() => handleDeleteReview(r.id)}
                  className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-rose-600 hover:bg-rose-100 transition"
                  title="Delete Review"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
