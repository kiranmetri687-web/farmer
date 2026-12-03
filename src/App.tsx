/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { User } from './types';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { FarmerDashboard } from './components/farmer/FarmerDashboard';
import { CustomerDashboard } from './components/customer/CustomerDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { safeJson } from './lib/api';
import { Sprout } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeTab, setActiveTabState] = useState<string>(() => {
    try {
      return sessionStorage.getItem('farmconnect_active_tab') || 'explore';
    } catch {
      return 'explore';
    }
  });
  const [customerView, setCustomerViewState] = useState<'marketplace' | 'enquiries'>(() => {
    try {
      const saved = sessionStorage.getItem('farmconnect_customer_view');
      return saved === 'enquiries' ? 'enquiries' : 'marketplace';
    } catch {
      return 'marketplace';
    }
  });

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('farmconnect_active_tab', tab);
    } catch {
      // ignore storage errors
    }
  };

  const setCustomerView = (view: 'marketplace' | 'enquiries') => {
    setCustomerViewState(view);
    try {
      sessionStorage.setItem('farmconnect_customer_view', view);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const res = await fetch('/api/auth/session', { credentials: 'include' });
        const data = await safeJson(res);
        if (!active) return;
        if (!res.ok) throw new Error(data.error || 'Failed to restore session');
        if (data.user) {
          setCurrentUser(data.user);
          const savedTab = sessionStorage.getItem('farmconnect_active_tab');
          if (!savedTab) {
            if (data.user.role === 'farmer') setActiveTab('farmer_dashboard');
            else if (data.user.role === 'admin') setActiveTab('admin_dashboard');
            else setActiveTab('explore');
          } else if (savedTab === 'farmer_dashboard' && data.user.role !== 'farmer') {
            setActiveTab('explore');
          } else if (savedTab === 'admin_dashboard' && data.user.role !== 'admin') {
            setActiveTab('explore');
          }
        } else {
          setCurrentUser(null);
          setActiveTab('explore');
          setCustomerView('marketplace');
        }
      } catch (err) {
        console.error('Failed to restore session:', err);
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch (err) {
      console.error('Logout request error:', err);
    }
    setCurrentUser(null);
    setActiveTab('explore');
    setCustomerView('marketplace');
    try {
      sessionStorage.removeItem('farmconnect_active_tab');
      sessionStorage.removeItem('farmconnect_customer_view');
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-950 flex flex-col selection:bg-emerald-600 selection:text-white">
      <Navbar
        currentUser={currentUser}
        onOpenAuth={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab === 'customer_dashboard') {
            setActiveTab('explore');
            setCustomerView('enquiries');
          } else {
            if (tab === 'explore') {
              setCustomerView('marketplace');
            }
            setActiveTab(tab);
          }
        }}
      />

      <main className="flex-1">
        {checkingSession ? (
          <div className="flex h-96 items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"></div>
          </div>
        ) : (
          <>
            {activeTab === 'explore' && (
              <CustomerDashboard
                currentUser={currentUser}
                onOpenAuth={() => setIsAuthOpen(true)}
                activeView={customerView}
                setActiveView={setCustomerView}
              />
            )}

            {activeTab === 'farmer_dashboard' && currentUser?.role === 'farmer' && (
              <FarmerDashboard currentUser={currentUser} />
            )}

            {activeTab === 'admin_dashboard' && currentUser?.role === 'admin' && (
              <AdminDashboard currentUser={currentUser} />
            )}

            {activeTab !== 'explore' && activeTab !== 'farmer_dashboard' && activeTab !== 'admin_dashboard' && (
              <div className="flex h-96 items-center justify-center">
                <p className="text-slate-500 font-medium">Please sign in with the appropriate role to access this dashboard.</p>
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-2xl bg-emerald-600 flex items-center justify-center text-white">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-white font-bold text-lg">FarmConnect Market</h3>
              <p className="text-xs text-slate-400">Local Farmer Market Information System</p>
            </div>
          </div>
          <p className="text-xs text-center md:text-left text-slate-500">
            Connecting farmers directly with customers. No middlemen, transparent pricing, live camera AI crop verification, and direct offline communication.
          </p>
          <div className="text-xs text-right md:text-right text-slate-500">
            © 2026 FarmConnect. All rights reserved.
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (user.role === 'farmer') setActiveTab('farmer_dashboard');
          else if (user.role === 'admin') setActiveTab('admin_dashboard');
          else {
            setActiveTab('explore');
            setCustomerView('marketplace');
          }
        }}
      />
    </div>
  );
}
