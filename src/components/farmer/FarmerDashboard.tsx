import React, { useState, useEffect } from 'react';
import { User, Product, DeliverySettings, Enquiry, Review, Report } from '../../types';
import { safeJson } from '../../lib/api';
import { CameraCaptureModal } from '../CameraCaptureModal';
import { Plus, Trash2, Edit3, Tag, DollarSign, Package, Star, MessageSquare, AlertTriangle, Truck, CheckCircle2, XCircle, Clock } from 'lucide-react';

interface FarmerDashboardProps {
  currentUser: User;
}

export const FarmerDashboard: React.FC<FarmerDashboardProps> = ({ currentUser }) => {
  const [dashboardData, setDashboardData] = useState<{
    stats: any;
    products: Product[];
    delivery: DeliverySettings | null;
    enquiries: Enquiry[];
    reviews: Review[];
    reports: Report[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'products' | 'enquiries' | 'delivery' | 'reviews'>('products');

  // Product form modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [availableQty, setAvailableQty] = useState('');
  const [unit, setUnit] = useState('kg');
  const [harvestDate, setHarvestDate] = useState('');
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // Discount modal state
  const [discountModalProduct, setDiscountModalProduct] = useState<Product | null>(null);
  const [discountPercent, setDiscountPercent] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [discStart, setDiscStart] = useState('');
  const [discExpiry, setDiscExpiry] = useState('');

  // Delivery settings form state
  const [homeDelivery, setHomeDelivery] = useState(true);
  const [farmPickup, setFarmPickup] = useState(true);
  const [chargePerKm, setChargePerKm] = useState('10');
  const [maxDistance, setMaxDistance] = useState('40');
  const [estDays, setEstDays] = useState('2');
  const [minQty, setMinQty] = useState('1');
  const [instructions, setInstructions] = useState('');

  // Feedback banner & loading states
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  const [updatingEnquiry, setUpdatingEnquiry] = useState(false);

  // Enquiry response modal
  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [enqStatus, setEnqStatus] = useState<any>('Accepted');
  const [finalPrice, setFinalPrice] = useState('');
  const [finalDeliveryCharge, setFinalDeliveryCharge] = useState('');
  const [estDeliveryDays, setEstDeliveryDays] = useState('');

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
  };

  const fetchDashboard = async () => {
    try {
      const res = await fetch(`/api/farmer/${currentUser.id}/dashboard`, { credentials: 'include' });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to load dashboard');
      setDashboardData(data);
      if (data.delivery) {
        setHomeDelivery(data.delivery.home_delivery === 1);
        setFarmPickup(data.delivery.farm_pickup === 1);
        setChargePerKm(data.delivery.charge_per_km.toString());
        setMaxDistance(data.delivery.max_delivery_distance.toString());
        setEstDays(data.delivery.estimated_delivery_days.toString());
        setMinQty(data.delivery.min_order_qty.toString());
        setInstructions(data.delivery.instructions || '');
      }
    } catch (err: any) {
      console.error('Failed to fetch farmer dashboard:', err);
      showFeedback('error', err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [currentUser.id]);

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setName('');
    setCategory('Vegetables');
    setDescription('');
    setImageUrl('https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80');
    setOriginalPrice('');
    setAvailableQty('');
    setUnit('kg');
    setHarvestDate('');
    setDeliveryAvailable(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setCategory(p.category);
    setDescription(p.description);
    setImageUrl(p.image_url);
    setOriginalPrice(p.original_price.toString());
    setAvailableQty(p.available_qty.toString());
    setUnit(p.unit);
    setHarvestDate(p.harvest_date || '');
    setDeliveryAvailable(p.delivery_available === 1);
    setIsModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProduct) return;
    setSavingProduct(true);
    setFeedback(null);

    const payload = {
      farmer_id: currentUser.id,
      name,
      category,
      description,
      image_url: imageUrl,
      original_price: Number(originalPrice),
      available_qty: Number(availableQty),
      unit,
      harvest_date: harvestDate,
      village: currentUser.village_town,
      district: currentUser.district,
      state: currentUser.state,
      pincode: currentUser.pincode,
      delivery_available: deliveryAvailable ? 1 : 0,
      ai_verification_status: 'Not Applicable',
      ai_verification_details: 'AI verification removed.',
    };

    try {
      const res = editingProduct
        ? await fetch(`/api/products/${editingProduct.id}`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify(payload),
          })
        : await fetch('/api/products', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify(payload),
          });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to save product.');

      setIsModalOpen(false);
      showFeedback('success', data.message || (editingProduct ? 'Product updated successfully.' : 'Product added successfully.'));
      await fetchDashboard();
    } catch (err: any) {
      console.error('Failed to save product:', err);
      showFeedback('error', err.message || 'Failed to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete || deletingProductId !== null) return;
    const targetId = productToDelete.id;
    setDeletingProductId(targetId);
    setFeedback(null);

    try {
      const res = await fetch(`/api/products/${targetId}?farmer_id=${currentUser.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ farmer_id: currentUser.id }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete product. Please try again.');
      }

      // Immediately update local UI state
      setDashboardData((prev) => {
        if (!prev) return prev;
        const remaining = prev.products.filter((p) => p.id !== targetId);
        return {
          ...prev,
          products: remaining,
          enquiries: prev.enquiries.filter((enq) => enq.product_id !== targetId),
          stats: {
            ...prev.stats,
            total: remaining.length,
            available: remaining.filter((p) => p.available_qty > 0 && p.status === 'approved').length,
            outOfStock: remaining.filter((p) => p.available_qty === 0).length,
            discounted: remaining.filter((p) => (p.discount_percentage || 0) > 0).length,
            pending: remaining.filter((p) => p.status === 'pending').length,
          },
        };
      });

      setProductToDelete(null);
      showFeedback('success', data.message || 'Product permanently deleted.');
      await fetchDashboard();
    } catch (err: any) {
      console.error('Failed to delete product:', err);
      setProductToDelete(null);
      showFeedback('error', err.message || 'Failed to delete product.');
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleSaveDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discountModalProduct) return;
    try {
      const res = await fetch(`/api/products/${discountModalProduct.id}/discount`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          farmer_id: currentUser.id,
          discount_percentage: Number(discountPercent),
          discounted_price: Number(discountPrice),
          start_date: discStart,
          expiry_date: discExpiry,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to apply discount');
      setDiscountModalProduct(null);
      showFeedback('success', data.message || 'Discount applied successfully.');
      fetchDashboard();
    } catch (err: any) {
      console.error('Failed to save discount:', err);
      showFeedback('error', err.message || 'Failed to apply discount.');
    }
  };

  const handleRemoveDiscount = async (productId: number) => {
    try {
      const res = await fetch(`/api/products/${productId}/discount?farmer_id=${currentUser.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ farmer_id: currentUser.id }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to remove discount');
      showFeedback('success', data.message || 'Discount removed.');
      fetchDashboard();
    } catch (err: any) {
      showFeedback('error', err.message || 'Failed to remove discount.');
    }
  };

  const handleSaveDeliverySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/farmer/${currentUser.id}/delivery`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          home_delivery: homeDelivery,
          farm_pickup: farmPickup,
          charge_per_km: Number(chargePerKm),
          max_delivery_distance: Number(maxDistance),
          estimated_delivery_days: Number(estDays),
          min_order_qty: Number(minQty),
          instructions,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update delivery settings');
      showFeedback('success', 'Delivery settings updated successfully!');
      fetchDashboard();
    } catch (err: any) {
      console.error('Failed to save delivery settings:', err);
      showFeedback('error', err.message || 'Failed to save delivery settings.');
    }
  };

  const handleUpdateEnquiryStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry || updatingEnquiry) return;
    if (selectedEnquiry.status === 'Cancelled') {
      showFeedback('error', 'Cancelled orders cannot be processed or delivered.');
      setSelectedEnquiry(null);
      return;
    }
    setUpdatingEnquiry(true);
    try {
      const res = await fetch(`/api/enquiries/${selectedEnquiry.id}/status`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          farmer_id: currentUser.id,
          status: enqStatus,
          final_price: finalPrice ? Number(finalPrice) : null,
          final_delivery_charge: finalDeliveryCharge ? Number(finalDeliveryCharge) : null,
          estimated_days: estDeliveryDays ? Number(estDeliveryDays) : null,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update order status.');
      setSelectedEnquiry(null);
      showFeedback('success', data.message || 'Order status updated successfully.');
      await fetchDashboard();
    } catch (err: any) {
      console.error('Failed to update enquiry:', err);
      showFeedback('error', err.message || 'Failed to update order status.');
    } finally {
      setUpdatingEnquiry(false);
    }
  };

  if (loading || !dashboardData) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"></div>
      </div>
    );
  }

  const { stats, products, delivery, enquiries, reviews, reports } = dashboardData;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Farmer Header Info */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-800 to-emerald-700 p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-100">
            Farmer Dashboard
          </span>
          <h2 className="text-3xl font-black mt-2">Welcome, {currentUser.full_name}</h2>
          <p className="text-emerald-100 text-sm mt-1">
            {currentUser.village_town}, {currentUser.district}, {currentUser.state} - {currentUser.pincode} | Mobile: {currentUser.mobile_number}
          </p>
        </div>
        <button
          onClick={handleOpenAddModal}
          className="flex items-center space-x-2 rounded-2xl bg-white px-6 py-3.5 font-bold text-emerald-800 shadow-lg hover:bg-emerald-50 transition active:scale-95"
        >
          <Plus className="h-5 w-5" />
          <span>Add New Product Crop</span>
        </button>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div className={`rounded-2xl px-5 py-4 border flex items-center justify-between gap-4 shadow-sm ${
          feedback.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-rose-50 border-rose-200 text-rose-900'
        }`}>
          <div className="flex items-center space-x-3 text-sm font-semibold">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 px-2 py-1 rounded-lg"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Listed</span>
            <Package className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">{stats.total}</p>
          <p className="text-xs text-slate-500 mt-1">Active live listings</p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Available Stock</span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-emerald-600 mt-2">{stats.available}</p>
          <p className="text-xs text-slate-500 mt-1">{stats.outOfStock} out of stock</p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Active Discounts</span>
            <Tag className="h-5 w-5 text-amber-600" />
          </div>
          <p className="text-3xl font-black text-amber-600 mt-2">{stats.discounted}</p>
          <p className="text-xs text-slate-500 mt-1">Special promotional offers</p>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Enquiries & Orders</span>
            <MessageSquare className="h-5 w-5 text-blue-600" />
          </div>
          <p className="text-3xl font-black text-blue-600 mt-2">{enquiries.length}</p>
          <p className="text-xs text-slate-500 mt-1">Customer direct requests</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-8">
        <button
          onClick={() => setActiveTab('products')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'products' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Manage Products ({products.length})
        </button>
        <button
          onClick={() => setActiveTab('enquiries')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'enquiries' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Customer Enquiries & Orders ({enquiries.length})
        </button>
        <button
          onClick={() => setActiveTab('delivery')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'delivery' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Delivery & Pickup Settings
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`pb-4 text-sm font-bold border-b-2 transition ${activeTab === 'reviews' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
        >
          Ratings & Reviews ({reviews.length})
        </button>
      </div>

      {/* PRODUCTS TAB */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-xl font-bold text-slate-900">Your Agricultural Products Catalog</h3>
            <button
              onClick={handleOpenAddModal}
              className="flex items-center space-x-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-md hover:bg-emerald-700 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Add Product</span>
            </button>
          </div>

          {products.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center border border-slate-200 shadow-sm space-y-3">
              <Package className="h-12 w-12 text-slate-400 mx-auto" />
              <h4 className="text-lg font-bold text-slate-800">No products listed yet</h4>
              <p className="text-sm text-slate-500">Start listing your crops to sell directly to customers.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((p) => (
                <div key={p.id} className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                      <img src={p.image_url || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80'} alt={p.name} className="h-full w-full object-cover" />
                      <div className="absolute top-3 left-3 flex flex-col space-y-1">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold shadow-md ${
                          p.status === 'approved' ? 'bg-emerald-600 text-white' :
                          p.status === 'rejected' ? 'bg-rose-600 text-white' :
                          'bg-amber-500 text-white'
                        }`}>
                          {p.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="absolute top-3 right-3">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-white/90 text-slate-800 shadow-md">
                          {p.category}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex justify-between items-start">
                        <h4 className="font-bold text-slate-900 text-lg leading-tight">{p.name}</h4>
                        <div className="text-right">
                          <span className="text-lg font-black text-emerald-700">₹{p.original_price}</span>
                          <span className="text-xs text-slate-500 block">per {p.unit}</span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <div>
                          <span className="text-slate-500">Available Qty:</span>
                          <p className="font-bold text-slate-800">{p.available_qty} {p.unit}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Harvest Date:</span>
                          <p className="font-bold text-slate-800">{p.harvest_date || 'N/A'}</p>
                        </div>
                      </div>

                      {p.discount_percentage && p.discount_percentage > 0 ? (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-2 text-xs flex justify-between items-center text-amber-800 font-semibold">
                          <span>🏷️ {p.discount_percentage}% OFF (₹{p.discounted_price}/{p.unit})</span>
                          <button onClick={() => handleRemoveDiscount(p.id)} className="text-rose-600 hover:underline">Remove</button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setDiscountModalProduct(p);
                            setDiscountPercent('');
                            setDiscountPrice('');
                          }}
                          className="w-full rounded-xl border border-amber-300 bg-amber-50/50 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
                        >
                          + Apply Discount Promotion
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex border-t border-slate-200 bg-slate-50 p-3 space-x-2">
                    <button
                      onClick={() => handleOpenEditModal(p)}
                      className="flex-1 rounded-xl bg-white border border-slate-300 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition flex items-center justify-center space-x-1"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingProductId === p.id}
                      onClick={() => setProductToDelete(p)}
                      className="rounded-xl bg-white border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition flex items-center justify-center space-x-1 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{deletingProductId === p.id ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ENQUIRIES TAB */}
      {activeTab === 'enquiries' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xl font-bold text-slate-900">Customer Enquiries & Orders</h3>
            <div className="flex items-center space-x-4 text-xs font-semibold text-slate-600">
              <span>Active: {enquiries.filter((e) => !['Delivered', 'Cancelled', 'Rejected'].includes(e.status)).length}</span>
              <span>Delivered: {enquiries.filter((e) => e.status === 'Delivered').length}</span>
              <span className="text-rose-600">Cancelled: {enquiries.filter((e) => e.status === 'Cancelled').length}</span>
            </div>
          </div>
          {enquiries.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center border border-slate-200 shadow-sm space-y-3">
              <MessageSquare className="h-12 w-12 text-slate-400 mx-auto" />
              <h4 className="text-lg font-bold text-slate-800">No customer enquiries yet</h4>
              <p className="text-sm text-slate-500">When customers send order enquiries, they will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {enquiries.map((e) => {
                const isCancelled = e.status === 'Cancelled';
                const isLocked = isCancelled || e.status === 'Delivered' || e.status === 'Rejected';
                return (
                  <div
                    key={e.id}
                    className={`rounded-2xl border p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 ${
                      isCancelled ? 'bg-rose-50/40 border-rose-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center space-x-3">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                          e.status === 'Accepted' || e.status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' :
                          e.status === 'Rejected' || e.status === 'Cancelled' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {e.status}
                        </span>
                        <span className="text-xs text-slate-500">Order #{e.id} • {new Date(e.created_at).toLocaleDateString()}</span>
                      </div>

                      <h4 className="text-lg font-bold text-slate-900">{e.product_name}</h4>
                      <p className="text-sm text-slate-600">
                        Customer: <span className="font-semibold text-slate-800">{e.customer_name}</span> ({e.customer_mobile})
                      </p>
                      <p className="text-sm text-slate-600">
                        Requested Qty: <span className="font-bold text-slate-900">{e.quantity} {e.unit}</span> | Type: <span className="uppercase font-semibold">{e.delivery_type}</span>
                      </p>
                      {e.delivery_type === 'home' && (
                        <p className="text-xs text-slate-500">Delivery Address: {e.delivery_address}</p>
                      )}
                      {e.message && (
                        <p className="text-xs italic bg-slate-50 p-2 rounded-lg text-slate-600">"{e.message}"</p>
                      )}
                      {isCancelled && (
                        <p className="text-xs font-semibold text-rose-700 bg-rose-100/70 px-3 py-1.5 rounded-lg inline-block">
                          Cancelled by customer — this order cannot be processed or delivered.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end space-y-3 w-full md:w-auto">
                      <div className="text-right">
                        <span className="text-xs text-slate-500">Estimated Total:</span>
                        <p className={`text-xl font-black ${isCancelled ? 'text-slate-400 line-through' : 'text-emerald-700'}`}>₹{e.total_cost}</p>
                      </div>
                      {isLocked ? (
                        <span className={`rounded-xl px-4 py-2 text-xs font-bold border ${
                          isCancelled
                            ? 'bg-rose-100 border-rose-200 text-rose-700'
                            : e.status === 'Delivered'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}>
                          {isCancelled ? 'Cancelled (Locked)' : e.status === 'Delivered' ? 'Delivered (Completed)' : 'Rejected (Closed)'}
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            setSelectedEnquiry(e);
                            setEnqStatus(e.status);
                            setFinalPrice(e.final_price?.toString() || e.total_cost.toString());
                            setFinalDeliveryCharge(e.estimated_delivery_charge?.toString() || '0');
                            setEstDeliveryDays(e.estimated_days?.toString() || '2');
                          }}
                          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition"
                        >
                          Update Order Status & Price
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DELIVERY SETTINGS TAB */}
      {activeTab === 'delivery' && (
        <div className="rounded-3xl bg-white border border-slate-200 p-8 shadow-sm max-w-2xl mx-auto space-y-6">
          <div>
            <h3 className="text-2xl font-bold text-slate-900">Configure Delivery & Pickup Options</h3>
            <p className="text-sm text-slate-500">Set your delivery terms for nearby customers.</p>
          </div>

          <form onSubmit={handleSaveDeliverySettings} className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <span className="font-bold text-slate-800">Home Delivery Available</span>
                <p className="text-xs text-slate-500">Allow customers to request doorstep delivery</p>
              </div>
              <input
                type="checkbox"
                checked={homeDelivery}
                onChange={(e) => setHomeDelivery(e.target.checked)}
                className="h-5 w-5 rounded text-emerald-600 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <span className="font-bold text-slate-800">Farm Pickup Available</span>
                <p className="text-xs text-slate-500">Allow customers to visit your farm directly without appointment</p>
              </div>
              <input
                type="checkbox"
                checked={farmPickup}
                onChange={(e) => setFarmPickup(e.target.checked)}
                className="h-5 w-5 rounded text-emerald-600 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Delivery Charge Per KM (₹)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={chargePerKm}
                  onChange={(e) => setChargePerKm(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Max Delivery Distance (KM)</label>
                <input
                  type="number"
                  required
                  value={maxDistance}
                  onChange={(e) => setMaxDistance(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Estimated Delivery Time (Days)</label>
                <input
                  type="number"
                  required
                  value={estDays}
                  onChange={(e) => setEstDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Minimum Order Qty</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={minQty}
                  onChange={(e) => setMinQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Additional Delivery Instructions</label>
              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. Please place orders 1 day in advance..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 py-3 font-bold text-white shadow-lg hover:bg-emerald-700 transition"
            >
              Save Delivery Settings
            </button>
          </form>
        </div>
      )}

      {/* REVIEWS TAB */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          <h3 className="text-xl font-bold text-slate-900">Customer Ratings & Reviews</h3>
          {reviews.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center border border-slate-200 shadow-sm space-y-3">
              <Star className="h-12 w-12 text-slate-400 mx-auto" />
              <h4 className="text-lg font-bold text-slate-800">No reviews yet</h4>
              <p className="text-sm text-slate-500">Reviews from verified customers will appear here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-900">{r.customer_name}</span>
                    <div className="flex items-center space-x-1 text-amber-500">
                      {Array.from({ length: r.rating }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-slate-600">"{r.comment}"</p>
                  <div className="flex justify-between items-center text-xs text-slate-400 pt-2 border-t border-slate-100">
                    <span>{new Date(r.created_at).toLocaleDateString()}</span>
                    {r.is_verified_purchase === 1 && (
                      <span className="text-emerald-600 font-bold">✓ Verified Purchase</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between bg-emerald-700 px-6 py-4 text-white">
              <h3 className="text-lg font-bold">{editingProduct ? 'Edit Agricultural Product' : 'Add New Agricultural Product'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="rounded-full p-1 text-emerald-100 hover:bg-emerald-600 transition">
                <XCircle className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Organic Red Tomatoes"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none bg-white"
                  >
                    <option value="Vegetables">Vegetables</option>
                    <option value="Fruits">Fruits</option>
                    <option value="Grains">Grains</option>
                    <option value="Pulses">Pulses</option>
                    <option value="Spices">Spices</option>
                    <option value="Flowers">Flowers</option>
                    <option value="Other">Other agricultural products</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your crop quality, farming methods..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {/* Live Camera & AI Verification integration */}
              <div className="rounded-2xl bg-emerald-50 p-4 border border-emerald-200 space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-emerald-900 text-sm">Product Photograph (Live Camera)</h4>
                    <p className="text-xs text-emerald-700">Capture live photograph with camera.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="flex items-center space-x-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition shadow-sm"
                  >
                    <span>Open Live Camera</span>
                  </button>
                  <CameraCaptureModal
                    isOpen={isCameraOpen}
                    onClose={() => setIsCameraOpen(false)}
                    productName={name}
                    onCapture={(imgUrl) => {
                      setImageUrl(imgUrl);
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Image URL (or captured photo)</label>
                  <input
                    type="text"
                    required
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none"
                  />
                </div>

                {imageUrl && (
                  <div className="relative aspect-video w-32 rounded-xl overflow-hidden border border-emerald-300 shadow-sm">
                    <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Original Price (₹)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(e.target.value)}
                    placeholder="40"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Available Qty</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={availableQty}
                    onChange={(e) => setAvailableQty(e.target.value)}
                    placeholder="100"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                  >
                    <option value="kg">kg</option>
                    <option value="unit">unit</option>
                    <option value="gram">gram</option>
                    <option value="litre">litre</option>
                    <option value="quintal">quintal</option>
                    <option value="piece">piece</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Harvest Date (Optional)</label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deliveryAvailable}
                      onChange={(e) => setDeliveryAvailable(e.target.checked)}
                      className="h-4 w-4 rounded text-emerald-600"
                    />
                    <span className="text-sm font-semibold text-slate-700">Delivery Available</span>
                  </label>
                </div>
              </div>

              <div className="flex space-x-3 pt-3">
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-lg hover:bg-emerald-700 transition disabled:opacity-50"
                >
                  {savingProduct ? 'Saving...' : editingProduct ? 'Update Product' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISCOUNT MODAL */}
      {discountModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Apply Discount Promotion</h3>
            <p className="text-xs text-slate-500">Product: {discountModalProduct.name} (Original: ₹{discountModalProduct.original_price}/{discountModalProduct.unit})</p>

            <form onSubmit={handleSaveDiscount} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Discount Percentage (%)</label>
                <input
                  type="number"
                  min="1"
                  max="99"
                  required
                  value={discountPercent}
                  onChange={(e) => {
                    const p = e.target.value;
                    setDiscountPercent(p);
                    if (p) {
                      const calc = discountModalProduct.original_price * (1 - Number(p) / 100);
                      setDiscountPrice(calc.toFixed(2));
                    }
                  }}
                  placeholder="15"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Discounted Final Price (₹)</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={discountPrice}
                  onChange={(e) => setDiscountPrice(e.target.value)}
                  placeholder="34"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={discStart}
                    onChange={(e) => setDiscStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={discExpiry}
                    onChange={(e) => setDiscExpiry(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDiscountModalProduct(null)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-amber-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-amber-700"
                >
                  Apply Discount
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ENQUIRY STATUS MODAL */}
      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Update Order / Enquiry Status</h3>
            <p className="text-xs text-slate-500">Customer: {selectedEnquiry.customer_name} | Product: {selectedEnquiry.product_name}</p>

            <form onSubmit={handleUpdateEnquiryStatus} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Order Status</label>
                <select
                  value={enqStatus}
                  onChange={(e) => setEnqStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none"
                >
                  <option value="Pending">Pending</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Preparing">Preparing</option>
                  <option value="Out for Delivery">Out for Delivery</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Final Price (₹)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={finalPrice}
                    onChange={(e) => setFinalPrice(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Charge (₹)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={finalDeliveryCharge}
                    onChange={(e) => setFinalDeliveryCharge(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Delivery Days</label>
                <input
                  type="number"
                  value={estDeliveryDays}
                  onChange={(e) => setEstDeliveryDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  disabled={updatingEnquiry}
                  onClick={() => setSelectedEnquiry(null)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingEnquiry}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
                >
                  {updatingEnquiry ? 'Updating...' : 'Save Order Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE PRODUCT CONFIRMATION MODAL */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="h-10 w-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Delete Product?</h3>
                <p className="text-xs text-slate-500">{productToDelete.name} • {productToDelete.category}</p>
              </div>
            </div>

            <p className="text-sm text-slate-600">
              Are you sure you want to permanently delete <span className="font-bold text-slate-900">"{productToDelete.name}"</span>? This will remove it from your catalog and the customer marketplace. This action cannot be undone.
            </p>

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                disabled={deletingProductId !== null}
                onClick={() => setProductToDelete(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProductId !== null}
                onClick={handleConfirmDeleteProduct}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-rose-700 transition disabled:opacity-50"
              >
                {deletingProductId !== null ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
