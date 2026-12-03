import React, { useState, useEffect } from 'react';
import { User, Product, Enquiry, Review } from '../../types';
import { safeJson } from '../../lib/api';
import { Search, Filter, Star, ShoppingBag, MapPin, Truck, Store, AlertTriangle, CheckCircle, X, ShieldCheck } from 'lucide-react';

interface CustomerDashboardProps {
  currentUser: User | null;
  onOpenAuth: () => void;
  activeView: 'marketplace' | 'enquiries';
  setActiveView: (view: 'marketplace' | 'enquiries') => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({ currentUser, onOpenAuth, activeView, setActiveView }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [district, setDistrict] = useState('');
  const [pincode, setPincode] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  // Selected Product for Details & Enquiry Modal
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [farmerDetails, setFarmerDetails] = useState<any>(null);
  const [deliveryType, setDeliveryType] = useState<'home' | 'pickup'>('home');
  const [orderQty, setOrderQty] = useState('1');
  const [customerAddress, setCustomerAddress] = useState(currentUser?.village_town || '');
  const [estimatedKm, setEstimatedKm] = useState('5');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [enquirySuccess, setEnquirySuccess] = useState<string | null>(null);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  // Customer enquiries list & action states
  const [myEnquiries, setMyEnquiries] = useState<Enquiry[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<Enquiry | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
  const [orderToRemove, setOrderToRemove] = useState<Enquiry | null>(null);
  const [removingOrderId, setRemovingOrderId] = useState<number | null>(null);

  // Report Modal
  const [reportingProduct, setReportingProduct] = useState<Product | null>(null);
  const [reportReason, setReportReason] = useState('Fake product photograph');
  const [reportDetails, setReportDetails] = useState('');

  // Review Modal
  const [reviewFarmerId, setReviewFarmerId] = useState<number | null>(null);
  const [reviewFarmerName, setReviewFarmerName] = useState('');
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewComment, setReviewComment] = useState('');

  const fetchProducts = async () => {
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (category !== 'All') params.append('category', category);
      if (minPrice) params.append('minPrice', minPrice);
      if (maxPrice) params.append('maxPrice', maxPrice);
      if (district) params.append('district', district);
      if (pincode) params.append('pincode', pincode);
      if (availableOnly) params.append('availableOnly', 'true');
      if (discountedOnly) params.append('discountedOnly', 'true');
      params.append('sortBy', sortBy);

      const res = await fetch(`/api/products?${params.toString()}`, { credentials: 'include' });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch products');
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch products:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyEnquiries = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/enquiries/customer/${currentUser.id}`, { credentials: 'include' });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch enquiries');
      setMyEnquiries(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch enquiries:', err);
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!currentUser || !orderToCancel || cancellingOrderId !== null) return;
    if (orderToCancel.status === 'Delivered') {
      setFeedback({ type: 'error', message: 'Cannot cancel an order that has already been delivered.' });
      setOrderToCancel(null);
      return;
    }

    const targetId = orderToCancel.id;
    setCancellingOrderId(targetId);
    setFeedback(null);

    try {
      const res = await fetch(`/api/enquiries/${targetId}/cancel`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ customer_id: currentUser.id }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data.error || 'Failed to cancel order.');
      }

      // Immediately update order status to Cancelled so it moves from Active Orders to Order History
      setMyEnquiries((prev) =>
        prev.map((item) => (item.id === targetId ? { ...item, status: 'Cancelled' } : item))
      );
      setOrderToCancel(null);
      setFeedback({
        type: 'success',
        message: data.message || `Order #${targetId} cancelled successfully.`,
      });
      await Promise.all([fetchMyEnquiries(), fetchProducts()]);
    } catch (err: any) {
      console.error('Failed to cancel order:', err);
      setOrderToCancel(null);
      setFeedback({
        type: 'error',
        message: err.message || 'Unable to cancel order. Please try again.',
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleConfirmRemoveOrder = async () => {
    if (!currentUser || !orderToRemove || removingOrderId !== null) return;
    const targetId = orderToRemove.id;
    setRemovingOrderId(targetId);
    setFeedback(null);

    try {
      const res = await fetch(`/api/enquiries/${targetId}?customer_id=${currentUser.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ customer_id: currentUser.id }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        throw new Error(data.error || 'Failed to remove order from history.');
      }

      setMyEnquiries((prev) => prev.filter((item) => item.id !== targetId));
      setOrderToRemove(null);
      setFeedback({ type: 'success', message: data.message || 'Order removed permanently from history.' });
      await fetchMyEnquiries();
    } catch (err: any) {
      console.error('Failed to delete enquiry:', err);
      setOrderToRemove(null);
      setFeedback({ type: 'error', message: err.message || 'Failed to remove order.' });
    } finally {
      setRemovingOrderId(null);
    }
  };

  useEffect(() => {
    fetchProducts();
    if (currentUser) {
      fetchMyEnquiries();
    } else {
      setMyEnquiries([]);
    }
  }, [search, category, minPrice, maxPrice, district, pincode, availableOnly, discountedOnly, sortBy, currentUser]);

  const handleOpenProduct = async (p: Product) => {
    setSelectedProduct(p);
    setDeliveryType('home');
    setOrderQty('1');
    setEnquiryMessage('');
    setEnquirySuccess(null);
    setEnquiryError(null);
    try {
      const res = await fetch(`/api/farmers/${p.farmer_id}`, { credentials: 'include' });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch farmer details');
      setFarmerDetails(data);
    } catch (err) {
      console.error('Failed to fetch farmer details:', err);
    }
  };

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!selectedProduct || !farmerDetails || submittingEnquiry) return;

    setSubmittingEnquiry(true);
    setEnquiryError(null);
    setEnquirySuccess(null);
    const unitPrice = selectedProduct.discounted_price || selectedProduct.original_price;
    const qty = Number(orderQty);
    const prodCost = unitPrice * qty;
    const chargePerKm = farmerDetails.delivery?.charge_per_km || 10;
    const km = deliveryType === 'home' ? Number(estimatedKm) : 0;
    const deliveryCharge = deliveryType === 'home' ? km * chargePerKm : 0;
    const total = prodCost + deliveryCharge;

    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          product_id: selectedProduct.id,
          customer_id: currentUser.id,
          farmer_id: selectedProduct.farmer_id,
          quantity: qty,
          delivery_type: deliveryType,
          delivery_address: deliveryType === 'home' ? customerAddress : 'Farm Pickup at ' + farmerDetails.farmer.full_address,
          estimated_product_cost: prodCost,
          estimated_delivery_charge: deliveryCharge,
          total_cost: total,
          message: enquiryMessage,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to place order');
      setEnquirySuccess(data.message);
      setSelectedProduct((prev) =>
        prev ? { ...prev, available_qty: Math.max(0, Number((prev.available_qty - qty).toFixed(4))) } : prev
      );
      await Promise.all([fetchMyEnquiries(), fetchProducts()]);
    } catch (err: any) {
      setEnquiryError(err.message || 'Unable to place order.');
    } finally {
      setSubmittingEnquiry(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!reportingProduct) return;
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          product_id: reportingProduct.id,
          customer_id: currentUser.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to submit report');
      setFeedback({ type: 'success', message: 'Product reported successfully. Administrator will investigate.' });
      setReportingProduct(null);
      setReportDetails('');
    } catch (err: any) {
      console.error('Report error:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to submit report.' });
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !reviewFarmerId) return;
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          farmer_id: reviewFarmerId,
          customer_id: currentUser.id,
          rating: Number(reviewRating),
          comment: reviewComment,
          is_verified_purchase: 1,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to submit review');
      setFeedback({ type: 'success', message: 'Review submitted successfully!' });
      setReviewFarmerId(null);
      setReviewComment('');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to submit review.' });
    }
  };

  const activeOrders = myEnquiries.filter((e) => !['Delivered', 'Cancelled', 'Rejected'].includes(e.status));
  const orderHistory = myEnquiries.filter((e) => ['Delivered', 'Cancelled', 'Rejected'].includes(e.status));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner & View Switcher */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-800 to-emerald-600 p-8 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-100">
            Direct Farmer Marketplace
          </span>
          <h2 className="text-3xl font-black mt-2">Discover Fresh Farm Produce Near You</h2>
          <p className="text-emerald-100 text-sm mt-1 max-w-xl">
            Connect directly with verified local farmers. Compare prices, inspect AI-verified crops, arrange home delivery or visit farms directly with zero middlemen.
          </p>
        </div>
        <div className="flex rounded-2xl bg-emerald-900/50 p-1.5 border border-emerald-500/30">
          <button
            onClick={() => setActiveView('marketplace')}
            className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${activeView === 'marketplace' ? 'bg-white text-emerald-800 shadow-md' : 'text-emerald-100 hover:text-white'}`}
          >
            Browse Marketplace
          </button>
          <button
            onClick={() => {
              if (!currentUser) {
                onOpenAuth();
              } else {
                setActiveView('enquiries');
              }
            }}
            className={`rounded-xl px-5 py-2.5 text-xs font-bold transition ${activeView === 'enquiries' ? 'bg-white text-emerald-800 shadow-md' : 'text-emerald-100 hover:text-white'}`}
          >
            My Enquiries & Orders ({myEnquiries.length})
          </button>
        </div>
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
              <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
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

      {activeView === 'marketplace' ? (
        <div className="space-y-8">
          {/* Search Bar & Filters */}
          <div className="rounded-3xl bg-white p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="relative">
              <Search className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by product name, crop, farmer name, village, district, state or pincode..."
                className="w-full rounded-2xl border border-slate-300 py-3 pl-12 pr-4 text-sm focus:border-emerald-600 focus:outline-none shadow-sm"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  <option value="Vegetables">Vegetables</option>
                  <option value="Fruits">Fruits</option>
                  <option value="Grains">Grains</option>
                  <option value="Pulses">Pulses</option>
                  <option value="Spices">Spices</option>
                  <option value="Flowers">Flowers</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">District</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="e.g. Pune"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Pincode</label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="412207"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Max Price (₹)</label>
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="500"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Sort By</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:outline-none"
                >
                  <option value="newest">Recently Added</option>
                  <option value="lowest_price">Lowest Price</option>
                  <option value="highest_price">Highest Price</option>
                  <option value="highest_rating">Highest Rated Farmers</option>
                  <option value="biggest_discount">Biggest Discounts</option>
                </select>
              </div>

              <div className="flex flex-col justify-end space-y-1">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={discountedOnly}
                    onChange={(e) => setDiscountedOnly(e.target.checked)}
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  <span className="text-xs font-semibold text-slate-700">Discounts Only</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  <span className="text-xs font-semibold text-slate-700">In Stock Only</span>
                </label>
              </div>
            </div>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="flex h-96 items-center justify-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"></div>
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-3xl bg-white p-16 text-center border border-slate-200 shadow-sm space-y-3">
              <ShoppingBag className="h-12 w-12 text-slate-400 mx-auto" />
              <h4 className="text-lg font-bold text-slate-800">No agricultural products found</h4>
              <p className="text-sm text-slate-500">Try modifying your search or location filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((p) => {
                const hasDiscount = p.discount_percentage && p.discount_percentage > 0;
                return (
                  <div key={p.id} className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between hover:shadow-md transition">
                    <div>
                      <div className="relative aspect-video w-full bg-slate-100 overflow-hidden cursor-pointer" onClick={() => handleOpenProduct(p)}>
                        <img src={p.image_url || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80'} alt={p.name} className="h-full w-full object-cover hover:scale-105 transition duration-300" />
                        
                        {hasDiscount && (
                          <div className="absolute top-3 left-3 bg-amber-500 text-white px-3 py-1 rounded-full text-xs font-black shadow-md flex items-center space-x-1">
                            <span>🏷️ {p.discount_percentage}% OFF</span>
                          </div>
                        )}

                        <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm text-slate-800 px-3 py-1 rounded-full text-xs font-bold shadow-md">
                          {p.category}
                        </div>
                      </div>

                      <div className="p-6 space-y-3">
                        <div className="flex justify-between items-start">
                          <h4 className="font-bold text-slate-900 text-lg leading-tight cursor-pointer hover:text-emerald-700 transition" onClick={() => handleOpenProduct(p)}>
                            {p.name}
                          </h4>
                          <div className="text-right">
                            {hasDiscount ? (
                              <div>
                                <span className="text-lg font-black text-emerald-700">₹{p.discounted_price}</span>
                                <span className="text-xs text-slate-400 line-through block">₹{p.original_price}</span>
                              </div>
                            ) : (
                              <span className="text-lg font-black text-emerald-700">₹{p.original_price}</span>
                            )}
                            <span className="text-[10px] text-slate-500 uppercase">per {p.unit}</span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>

                        <div className="flex items-center justify-between text-xs bg-slate-50 p-3 rounded-2xl border border-slate-200">
                          <div>
                            <span className="text-slate-500 block">Farmer</span>
                            <span className="font-bold text-slate-900">{p.farmer_name}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Location</span>
                            <span className="font-bold text-slate-900 flex items-center space-x-1">
                              <MapPin className="h-3 w-3 text-emerald-600" />
                              <span>{p.village || p.district}</span>
                            </span>
                          </div>
                          {p.farmer_rating && (
                            <div>
                              <span className="text-slate-500 block">Rating</span>
                              <span className="font-bold text-amber-500 flex items-center space-x-0.5">
                                <Star className="h-3 w-3 fill-current" />
                                <span>{Number(p.farmer_rating).toFixed(1)}</span>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-6 pt-0 space-y-2">
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleOpenProduct(p)}
                          className="flex-1 rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition flex items-center justify-center space-x-1.5"
                        >
                          <ShoppingBag className="h-4 w-4" />
                          <span>View Details & Enquire</span>
                        </button>
                        <button
                          onClick={() => setReportingProduct(p)}
                          title="Report Product"
                          className="rounded-xl border border-slate-200 p-3 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <AlertTriangle className="h-4 w-4" />
                        </button>
                      </div>


                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* MY ENQUIRIES & ORDERS TAB */
        <div className="space-y-8">
          {/* ACTIVE ORDERS SECTION */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900">Active Orders ({activeOrders.length})</h3>
              <span className="text-xs text-slate-500">Orders currently pending or being prepared/delivered</span>
            </div>

            {activeOrders.length === 0 ? (
              <div className="rounded-3xl bg-white p-10 text-center border border-slate-200 shadow-sm space-y-2">
                <ShoppingBag className="h-10 w-10 text-slate-400 mx-auto" />
                <h4 className="text-base font-bold text-slate-800">No active orders</h4>
                <p className="text-sm text-slate-500">Browse the marketplace to place a new order with local farmers.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeOrders.map((e) => (
                  <div key={e.id} className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex items-center space-x-4">
                      <img src={e.image_url || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=200&q=80'} alt={e.product_name} className="h-20 w-20 rounded-2xl object-cover shadow-sm" />
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                            e.status === 'Accepted' || e.status === 'Preparing' || e.status === 'Out for Delivery'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {e.status}
                          </span>
                          <span className="text-xs text-slate-400">Order #{e.id} • {new Date(e.created_at).toLocaleDateString()}</span>
                        </div>
                        <h4 className="text-lg font-bold text-slate-900">{e.product_name}</h4>
                        <p className="text-xs text-slate-600">
                          Farmer: <span className="font-semibold text-slate-800">{e.farmer_name}</span> ({e.farmer_mobile}) • {e.farmer_village}, {e.farmer_district}
                        </p>
                        <p className="text-xs text-slate-500">
                          Qty: <span className="font-bold text-slate-800">{e.quantity} {e.unit}</span> | Type: <span className="uppercase font-semibold">{e.delivery_type}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end space-y-3 w-full md:w-auto">
                      <div className="text-right">
                        <span className="text-xs text-slate-500">Total Estimated Amount:</span>
                        <p className="text-2xl font-black text-emerald-700">₹{e.total_cost}</p>
                      </div>

                      <div className="flex space-x-2">
                        <button
                          type="button"
                          disabled={cancellingOrderId === e.id}
                          onClick={() => setOrderToCancel(e)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition flex items-center space-x-1 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{cancellingOrderId === e.id ? 'Cancelling...' : 'Cancel Order'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ORDER HISTORY SECTION */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900">Order History ({orderHistory.length})</h3>
              <span className="text-xs text-slate-500">Delivered, cancelled, and rejected orders</span>
            </div>

            {orderHistory.length === 0 ? (
              <div className="rounded-3xl bg-white p-10 text-center border border-slate-200 shadow-sm space-y-2">
                <CheckCircle className="h-10 w-10 text-slate-300 mx-auto" />
                <h4 className="text-base font-bold text-slate-800">No past orders yet</h4>
                <p className="text-sm text-slate-500">Completed or cancelled orders will appear here.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {orderHistory.map((e) => (
                  <div
                    key={e.id}
                    className={`rounded-3xl border p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6 ${
                      e.status === 'Cancelled' ? 'bg-rose-50/30 border-rose-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center space-x-4">
                      <img src={e.image_url || 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=200&q=80'} alt={e.product_name} className="h-20 w-20 rounded-2xl object-cover shadow-sm" />
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                            e.status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {e.status}
                          </span>
                          <span className="text-xs text-slate-400">Order #{e.id} • {new Date(e.created_at).toLocaleDateString()}</span>
                        </div>
                        <h4 className="text-lg font-bold text-slate-900">{e.product_name}</h4>
                        <p className="text-xs text-slate-600">
                          Farmer: <span className="font-semibold text-slate-800">{e.farmer_name}</span> ({e.farmer_mobile}) • {e.farmer_village}, {e.farmer_district}
                        </p>
                        <p className="text-xs text-slate-500">
                          Qty: <span className="font-bold text-slate-800">{e.quantity} {e.unit}</span> | Type: <span className="uppercase font-semibold">{e.delivery_type}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end space-y-3 w-full md:w-auto">
                      <div className="text-right">
                        <span className="text-xs text-slate-500">Total Amount:</span>
                        <p className={`text-2xl font-black ${e.status === 'Cancelled' ? 'text-slate-400 line-through' : 'text-emerald-700'}`}>₹{e.total_cost}</p>
                      </div>

                      <div className="flex space-x-2">
                        {e.status === 'Delivered' && (
                          <button
                            onClick={() => {
                              setReviewFarmerId(e.farmer_id);
                              setReviewFarmerName(e.farmer_name || 'Farmer');
                            }}
                            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-amber-600 transition flex items-center space-x-1"
                          >
                            <Star className="h-3.5 w-3.5 fill-current" />
                            <span>Rate Farmer</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={removingOrderId === e.id}
                          onClick={() => setOrderToRemove(e)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 transition flex items-center space-x-1 disabled:opacity-50"
                        >
                          <span>{removingOrderId === e.id ? 'Removing...' : 'Remove Order'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRODUCT DETAILS & ENQUIRY MODAL */}
      {selectedProduct && farmerDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between bg-emerald-700 px-6 py-4 text-white">
              <h3 className="text-lg font-bold">Product & Farmer Details</h3>
              <button onClick={() => setSelectedProduct(null)} className="rounded-full p-1 text-emerald-100 hover:bg-emerald-600 transition">
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="aspect-video sm:aspect-square w-full rounded-2xl overflow-hidden bg-slate-100 shadow-inner">
                  <img src={selectedProduct.image_url} alt={selectedProduct.name} className="h-full w-full object-cover" />
                </div>
                <div className="space-y-3">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                    {selectedProduct.category}
                  </span>
                  <h3 className="text-2xl font-black text-slate-900">{selectedProduct.name}</h3>
                  <div className="text-xl font-black text-emerald-700">
                    ₹{selectedProduct.discounted_price || selectedProduct.original_price} <span className="text-xs font-normal text-slate-500">per {selectedProduct.unit}</span>
                  </div>
                  <p className="text-xs text-slate-600">{selectedProduct.description}</p>

                  <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2 text-xs">
                    <p className="font-bold text-slate-800">Farmer: {farmerDetails.farmer.full_name}</p>
                    <p className="text-slate-600">Location: {farmerDetails.farmer.village_town}, {farmerDetails.farmer.district}, {farmerDetails.farmer.state} - {farmerDetails.farmer.pincode}</p>
                    <p className="text-slate-600">Farm Address: {farmerDetails.farmer.full_address}</p>

                  </div>
                </div>
              </div>

              {/* Order Checkout Form */}
              <form onSubmit={handleSendEnquiry} className="rounded-2xl bg-emerald-50/70 p-6 border border-emerald-200 space-y-4">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-emerald-900 text-sm">Direct Order Checkout</h4>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                    Available Stock: {selectedProduct.available_qty} {selectedProduct.unit}
                  </span>
                </div>

                {enquirySuccess && (
                  <div className="rounded-xl bg-emerald-100 p-3 text-xs text-emerald-800 font-bold border border-emerald-300">
                    {enquirySuccess}
                  </div>
                )}

                {enquiryError && (
                  <div className="rounded-xl bg-rose-100 p-3 text-xs text-rose-800 font-bold border border-rose-300">
                    {enquiryError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Required Quantity ({selectedProduct.unit})</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      required
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Option</label>
                    <select
                      value={deliveryType}
                      onChange={(e) => setDeliveryType(e.target.value as any)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                    >
                      {farmerDetails.delivery?.home_delivery === 1 && <option value="home">Home Delivery</option>}
                      {farmerDetails.delivery?.farm_pickup === 1 && <option value="pickup">Farm Pickup (Visit directly)</option>}
                    </select>
                  </div>
                </div>

                {deliveryType === 'home' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Your Delivery Address</label>
                      <input
                        type="text"
                        required
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="House No, Street, Pincode"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Approx. Delivery Distance (KM)</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={estimatedKm}
                        onChange={(e) => setEstimatedKm(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                      />
                      <span className="text-[10px] text-slate-500 mt-0.5 block">Delivery charge: ₹{farmerDetails.delivery?.charge_per_km || 10}/km</span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Message / Instructions (Optional)</label>
                  <textarea
                    rows={2}
                    value={enquiryMessage}
                    onChange={(e) => setEnquiryMessage(e.target.value)}
                    placeholder="Any specific delivery instructions or questions..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none"
                  />
                </div>

                <div className="rounded-xl bg-white p-3 border border-emerald-200 flex justify-between items-center text-xs">
                  <div>
                    <span className="text-slate-500">Estimated Total Cost:</span>
                    <p className="text-base font-black text-emerald-700">
                      ₹{((selectedProduct.discounted_price || selectedProduct.original_price) * Number(orderQty || 1) + (deliveryType === 'home' ? Number(estimatedKm || 5) * (farmerDetails.delivery?.charge_per_km || 10) : 0)).toFixed(2)}
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={submittingEnquiry}
                    className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    {submittingEnquiry ? 'Processing Order...' : 'Confirm & Place Order'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* REPORT PRODUCT MODAL */}
      {reportingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Report Product Listing</h3>
            <p className="text-xs text-slate-500">Product: {reportingProduct.name}</p>

            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Reason for Report</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none"
                >
                  <option value="Fake product photograph">Fake product photograph</option>
                  <option value="Wrong product description">Wrong product description</option>
                  <option value="Incorrect price">Incorrect price</option>
                  <option value="Product unavailable">Product unavailable</option>
                  <option value="Fake farmer information">Fake farmer information</option>
                  <option value="Other misleading information">Other misleading information</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Additional Details</label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Provide details for investigation..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReportingProduct(null)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-rose-700"
                >
                  Submit Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {reviewFarmerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Rate Farmer: {reviewFarmerName}</h3>

            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Rating (1 to 5 Stars)</label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:outline-none"
                >
                  <option value="5">⭐⭐⭐⭐⭐ (5 - Excellent)</option>
                  <option value="4">⭐⭐⭐⭐ (4 - Very Good)</option>
                  <option value="3">⭐⭐⭐ (3 - Good)</option>
                  <option value="2">⭐⭐ (2 - Fair)</option>
                  <option value="1">⭐ (1 - Poor)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Written Review</label>
                <textarea
                  rows={3}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Write about product quality, freshness and farmer behavior..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewFarmerId(null)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-amber-600"
                >
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CANCEL ORDER CONFIRMATION MODAL */}
      {orderToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="h-10 w-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Cancel Order #{orderToCancel.id}?</h3>
                <p className="text-xs text-slate-500">{orderToCancel.product_name} • {orderToCancel.quantity} {orderToCancel.unit}</p>
              </div>
            </div>

            <p className="text-sm text-slate-600">
              Are you sure you want to cancel this order with <span className="font-bold text-slate-900">{orderToCancel.farmer_name}</span>? The order status will change to <span className="font-bold text-rose-700">Cancelled</span> and it will move to your Order History.
            </p>

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                disabled={cancellingOrderId !== null}
                onClick={() => setOrderToCancel(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={cancellingOrderId !== null}
                onClick={handleConfirmCancelOrder}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-rose-700 transition disabled:opacity-50"
              >
                {cancellingOrderId !== null ? 'Cancelling...' : 'Confirm Cancel Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REMOVE ORDER FROM HISTORY CONFIRMATION MODAL */}
      {orderToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl bg-white shadow-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Remove Order from History?</h3>
            <p className="text-sm text-slate-600">
              Are you sure you want to permanently remove Order #{orderToRemove.id} ({orderToRemove.product_name}) from your order history?
            </p>

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                disabled={removingOrderId !== null}
                onClick={() => setOrderToRemove(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
              >
                Keep
              </button>
              <button
                type="button"
                disabled={removingOrderId !== null}
                onClick={handleConfirmRemoveOrder}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white shadow-md hover:bg-rose-700 transition disabled:opacity-50"
              >
                {removingOrderId !== null ? 'Removing...' : 'Remove Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
