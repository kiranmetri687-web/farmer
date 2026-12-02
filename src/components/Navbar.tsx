import React from 'react';
import { User } from '../types';
import { Sprout, LogOut, UserCircle, ShieldCheck, ShoppingCart, Tractor } from 'lucide-react';

interface NavbarProps {
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentUser, onOpenAuth, onLogout, activeTab, setActiveTab }) => {
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-emerald-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('explore')}>
          <div className="h-12 w-12 rounded-2xl bg-emerald-700 flex items-center justify-center text-white shadow-md">
            <Sprout className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center space-x-1">
              <span>FarmConnect</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Direct</span>
            </h1>
            <p className="text-xs text-slate-500 font-medium">Local Farmer Market Information System</p>
          </div>
        </div>

        <nav className="hidden md:flex items-center space-x-6">
          <button
            onClick={() => setActiveTab('explore')}
            className={`text-sm font-bold transition flex items-center space-x-1.5 ${activeTab === 'explore' ? 'text-emerald-700' : 'text-slate-600 hover:text-emerald-600'}`}
          >
            <ShoppingCart className="h-4 w-4" />
            <span>Marketplace</span>
          </button>

          {currentUser?.role === 'farmer' && (
            <button
              onClick={() => setActiveTab('farmer_dashboard')}
              className={`text-sm font-bold transition flex items-center space-x-1.5 ${activeTab === 'farmer_dashboard' ? 'text-emerald-700' : 'text-slate-600 hover:text-emerald-600'}`}
            >
              <Tractor className="h-4 w-4" />
              <span>Farmer Dashboard</span>
            </button>
          )}

          {currentUser?.role === 'customer' && (
            <button
              onClick={() => setActiveTab('customer_dashboard')}
              className={`text-sm font-bold transition flex items-center space-x-1.5 ${activeTab === 'customer_dashboard' ? 'text-emerald-700' : 'text-slate-600 hover:text-emerald-600'}`}
            >
              <UserCircle className="h-4 w-4" />
              <span>My Enquiries & Orders</span>
            </button>
          )}

          {currentUser?.role === 'admin' && (
            <button
              onClick={() => setActiveTab('admin_dashboard')}
              className={`text-sm font-bold transition flex items-center space-x-1.5 ${activeTab === 'admin_dashboard' ? 'text-emerald-700' : 'text-slate-600 hover:text-emerald-600'}`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin Dashboard</span>
            </button>
          )}
        </nav>

        <div className="flex items-center space-x-3">
          {currentUser ? (
            <div className="flex items-center space-x-3 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-full shadow-sm">
              <div className="flex items-center space-x-2">
                <div className="h-8 w-8 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs">
                  {currentUser.full_name.charAt(0)}
                </div>
                <div className="text-left hidden sm:block">
                  <p className="text-xs font-bold text-slate-800 leading-none">{currentUser.full_name}</p>
                  <span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wider">{currentUser.role}</span>
                </div>
              </div>
              <button
                onClick={onLogout}
                title="Logout"
                className="rounded-full p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-700 transition"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
