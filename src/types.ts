export type UserRole = 'farmer' | 'customer' | 'admin';

export interface User {
  id: number;
  email: string;
  role: UserRole;
  full_name: string;
  mobile_number: string;
  village_town?: string;
  district?: string;
  state?: string;
  pincode?: string;
  full_address?: string;
  status: 'active' | 'suspended';
  created_at?: string;
}

export interface Product {
  id: number;
  farmer_id: number;
  name: string;
  category: string;
  description: string;
  image_url: string;
  original_price: number;
  available_qty: number;
  unit: string;
  harvest_date?: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  delivery_available: number;
  status: 'pending' | 'approved' | 'rejected';
  ai_verification_status: string;
  ai_verification_details: string;
  created_at: string;
  farmer_name?: string;
  farmer_mobile?: string;
  discount_percentage?: number;
  discounted_price?: number;
  disc_start?: string;
  disc_expiry?: string;
  farmer_rating?: number;
  review_count?: number;
}

export interface DeliverySettings {
  id: number;
  farmer_id: number;
  home_delivery: number;
  farm_pickup: number;
  charge_per_km: number;
  max_delivery_distance: number;
  estimated_delivery_days: number;
  min_order_qty: number;
  instructions: string;
}

export interface Enquiry {
  id: number;
  product_id: number;
  customer_id: number;
  farmer_id: number;
  quantity: number;
  delivery_type: 'home' | 'pickup';
  delivery_address: string;
  estimated_product_cost: number;
  estimated_delivery_charge: number;
  total_cost: number;
  message: string;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Preparing' | 'Out for Delivery' | 'Delivered' | 'Cancelled';
  final_price?: number;
  final_delivery_charge?: number;
  estimated_days?: number;
  created_at: string;
  product_name?: string;
  unit?: string;
  image_url?: string;
  farmer_name?: string;
  farmer_mobile?: string;
  farmer_village?: string;
  farmer_district?: string;
  customer_name?: string;
  customer_mobile?: string;
}

export interface Review {
  id: number;
  farmer_id: number;
  customer_id: number;
  product_id?: number;
  rating: number;
  comment: string;
  is_verified_purchase: number;
  reported: number;
  created_at: string;
  customer_name?: string;
  farmer_name?: string;
}

export interface Report {
  id: number;
  product_id: number;
  customer_id: number;
  reason: string;
  details: string;
  status: 'Pending' | 'Resolved' | 'Dismissed';
  created_at: string;
  product_name?: string;
  image_url?: string;
  farmer_name?: string;
  customer_name?: string;
}
