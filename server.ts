import express from 'express';
import Database from 'better-sqlite3';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database('database.sqlite');
db.pragma('foreign_keys = ON');

// Initialize Gemini AI Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Initialize Database Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('farmer', 'customer', 'admin')),
    full_name TEXT NOT NULL,
    mobile_number TEXT NOT NULL,
    village_town TEXT,
    district TEXT,
    state TEXT,
    pincode TEXT,
    full_address TEXT,
    status TEXT DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    farmer_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    original_price REAL NOT NULL,
    available_qty REAL NOT NULL,
    unit TEXT NOT NULL DEFAULT 'kg',
    harvest_date TEXT,
    village TEXT,
    district TEXT,
    state TEXT,
    pincode TEXT,
    delivery_available INTEGER DEFAULT 1,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    ai_verification_status TEXT DEFAULT 'Needs Manual Review',
    ai_verification_details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS discounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER UNIQUE NOT NULL,
    discount_percentage REAL,
    discounted_price REAL NOT NULL,
    start_date TEXT,
    expiry_date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS delivery_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    farmer_id INTEGER UNIQUE NOT NULL,
    home_delivery INTEGER DEFAULT 1,
    farm_pickup INTEGER DEFAULT 1,
    charge_per_km REAL DEFAULT 10.0,
    max_delivery_distance REAL DEFAULT 50.0,
    estimated_delivery_days INTEGER DEFAULT 2,
    min_order_qty REAL DEFAULT 1.0,
    instructions TEXT,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    farmer_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    delivery_type TEXT NOT NULL CHECK(delivery_type IN ('home', 'pickup')),
    delivery_address TEXT,
    estimated_product_cost REAL NOT NULL,
    estimated_delivery_charge REAL DEFAULT 0,
    total_cost REAL NOT NULL,
    message TEXT,
    status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Accepted', 'Rejected', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled')),
    final_price REAL,
    final_delivery_charge REAL,
    estimated_days INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    farmer_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    product_id INTEGER,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT,
    is_verified_purchase INTEGER DEFAULT 0,
    reported INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    details TEXT,
    status TEXT DEFAULT 'Pending' CHECK(status IN ('Pending', 'Resolved', 'Dismissed')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Seed initial data if empty
const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
if (userCount.count === 0) {
  console.log('Seeding initial database data...');

  // Admin user
  const adminInsert = db.prepare(`
    INSERT INTO users (email, password, role, full_name, mobile_number, village_town, district, state, pincode, full_address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  adminInsert.run('admin@farmconnect.com', 'admin123', 'admin', 'System Administrator', '9876543210', 'Central Admin', 'Pune', 'Maharashtra', '411001', 'HQ Pune');

  // Farmers
  const farmer1 = adminInsert.run('ramesh@farmer.com', 'farmer123', 'farmer', 'Ramesh Kumar', '9822113344', 'Wagholi', 'Pune', 'Maharashtra', '412207', 'Green Valley Farm, Wagholi, Pune');
  const farmer2 = adminInsert.run('sunita@farmer.com', 'farmer123', 'farmer', 'Sunita Patil', '9765432109', 'Ozar', 'Nashik', 'Maharashtra', '422206', 'Patil Agro Fields, Ozar, Nashik');

  // Customers
  const customer1 = adminInsert.run('customer@gmail.com', 'customer123', 'customer', 'Amit Sharma', '9988776655', 'Koregaon Park', 'Pune', 'Maharashtra', '411001', 'Flat 402, Greenwoods, Koregaon Park');

  const f1Id = farmer1.lastInsertRowid;
  const f2Id = farmer2.lastInsertRowid;
  const c1Id = customer1.lastInsertRowid;

  // Delivery settings
  const delInsert = db.prepare(`
    INSERT INTO delivery_settings (farmer_id, home_delivery, farm_pickup, charge_per_km, max_delivery_distance, estimated_delivery_days, instructions)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  delInsert.run(f1Id, 1, 1, 12.0, 30.0, 1, 'Please ensure gate is accessible for delivery bike.');
  delInsert.run(f2Id, 1, 1, 15.0, 45.0, 2, 'Contact before arrival.');



  console.log('Database seeded successfully.');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  const SESSION_COOKIE = 'fc_session';

  const parseCookies = (cookieHeader?: string): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!cookieHeader) return out;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          out[key] = decodeURIComponent(val);
        } catch {
          out[key] = val;
        }
      }
    }
    return out;
  };

  const isHttpsRequest = (req: express.Request) => {
    return req.secure || req.headers['x-forwarded-proto'] === 'https';
  };

  const buildCookieString = (value: string, maxAgeSeconds: number, req: express.Request) => {
    const base = `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; Path=/; Max-Age=${maxAgeSeconds}`;
    if (isHttpsRequest(req)) {
      return `${base}; Secure; SameSite=None; Partitioned`;
    }
    return `${base}; SameSite=Lax`;
  };

  const createSessionForUser = (userId: number, req: express.Request, res: express.Response) => {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
    res.setHeader('Set-Cookie', buildCookieString(token, 7 * 24 * 60 * 60, req));
  };

  const getSessionUser = (req: express.Request): any | null => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;
    const row = db.prepare(`
      SELECT u.id, u.email, u.role, u.full_name, u.mobile_number, u.village_town, u.district, u.state, u.pincode, u.full_address, u.status, u.created_at, s.expires_at
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token = ?
    `).get(token) as any;
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now() || row.status === 'suspended') {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    const { expires_at: _, ...user } = row;
    return user;
  };

  const verifyCsrfForCookieMutation = (req: express.Request): boolean => {
    if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    if (!origin || !expectedHost) return true;
    try {
      const originHost = new URL(origin).host;
      return originHost === expectedHost;
    } catch {
      return false;
    }
  };

  const resolveActor = (req: express.Request, fallbackActorId?: any): { user: any | null; error?: { status: number; message: string } } => {
    const sessionUser = getSessionUser(req);
    if (sessionUser) {
      if (!verifyCsrfForCookieMutation(req)) {
        return { user: null, error: { status: 403, message: 'Invalid request origin.' } };
      }
      if (fallbackActorId !== undefined && fallbackActorId !== null && fallbackActorId !== '' && Number(fallbackActorId) !== Number(sessionUser.id)) {
        return { user: null, error: { status: 403, message: 'Permission denied. Authenticated user mismatch.' } };
      }
      return { user: sessionUser };
    }

    if (fallbackActorId === undefined || fallbackActorId === null || fallbackActorId === '') {
      return { user: null, error: { status: 401, message: 'Authentication required. Please sign in.' } };
    }

    const parsedId = Number(fallbackActorId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return { user: null, error: { status: 400, message: 'Invalid user identifier.' } };
    }

    const user = db.prepare(`
      SELECT id, email, role, full_name, mobile_number, village_town, district, state, pincode, full_address, status, created_at
      FROM users WHERE id = ?
    `).get(parsedId) as any;

    if (!user) {
      return { user: null, error: { status: 401, message: 'User account not found.' } };
    }
    if (user.status === 'suspended') {
      return { user: null, error: { status: 403, message: 'Your account has been suspended.' } };
    }
    return { user };
  };

  // --- API Routes ---

  // Auth: Get active session user
  app.get('/api/auth/session', (req, res) => {
    try {
      const user = getSessionUser(req);
      res.json({ user: user || null });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Logout
  app.post('/api/auth/logout', (req, res) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE];
      if (token) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      }
      res.setHeader('Set-Cookie', buildCookieString('', 0, req));
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Register
  app.post('/api/auth/register', (req, res) => {
    try {
      const { email, password, role, full_name, mobile_number, village_town, district, state, pincode, full_address } = req.body;
      if (!email || !password || !role || !full_name || !mobile_number) {
        return res.status(400).json({ error: 'Missing required registration fields' });
      }
      if (!['farmer', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid registration role' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return res.status(400).json({ error: 'Email is already registered. Please login.' });
      }

      const stmt = db.prepare(`
        INSERT INTO users (email, password, role, full_name, mobile_number, village_town, district, state, pincode, full_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const info = stmt.run(email, password, role, full_name, mobile_number, village_town || '', district || '', state || '', pincode || '', full_address || '');
      
      const newUser = db.prepare('SELECT id, email, role, full_name, mobile_number, village_town, district, state, pincode, full_address, status FROM users WHERE id = ?').get(info.lastInsertRowid) as any;

      // If farmer, create default delivery settings
      if (role === 'farmer') {
        db.prepare(`
          INSERT INTO delivery_settings (farmer_id, home_delivery, farm_pickup, charge_per_km, max_delivery_distance, estimated_delivery_days)
          VALUES (?, 1, 1, 10.0, 40.0, 2)
        `).run(info.lastInsertRowid);
      }

      createSessionForUser(newUser.id, req, res);
      res.json({ success: true, user: newUser });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Login
  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password, role } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const user = db.prepare('SELECT * FROM users WHERE email = ? AND password = ?').get(email, password) as any;
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      if (user.status === 'suspended') {
        return res.status(403).json({ error: 'Your account has been suspended by the administrator.' });
      }

      if (role && user.role !== role) {
        return res.status(403).json({ error: `This account is registered as a ${user.role}, not a ${role}.` });
      }

      createSessionForUser(user.id, req, res);
      const { password: _, ...userInfo } = user;
      res.json({ success: true, user: userInfo });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Forgot Password - Send Reset Link to Registered Email
  app.post('/api/auth/forgot-password', (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: 'Email address is required' });
      }

      const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (!user) {
        return res.status(404).json({ error: 'Registered email not found in system' });
      }

      const resetToken = Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12);
      
      db.exec(`
        CREATE TABLE IF NOT EXISTS password_resets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL,
          token TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);

      db.prepare('INSERT INTO password_resets (email, token) VALUES (?, ?)').run(email, resetToken);

      res.json({
        success: true,
        message: `Password reset link successfully sent to registered email: ${email}`,
        resetToken: resetToken,
        simulatedEmailNotice: `[Simulated Outgoing Email to ${email}]: Subject: Password Reset Request. Click your reset link or use token: ${resetToken}`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reset Password with Token
  app.post('/api/auth/reset-password', (req, res) => {
    try {
      const { email, token, newPassword } = req.body;
      if (!email || !token || !newPassword) {
        return res.status(400).json({ error: 'Email, token, and new password are required' });
      }

      const record = db.prepare('SELECT * FROM password_resets WHERE email = ? AND token = ? ORDER BY id DESC LIMIT 1').get(email, token);
      if (!record) {
        return res.status(400).json({ error: 'Invalid or expired password reset token.' });
      }

      db.prepare('UPDATE users SET password = ? WHERE email = ?').run(newPassword, email);
      db.prepare('DELETE FROM password_resets WHERE email = ?').run(email);

      res.json({ success: true, message: 'Password reset successfully. You can now sign in with your new password.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get All Approved Products (with filters, search, sorting)
  app.get('/api/products', (req, res) => {
    try {
      const { search, category, minPrice, maxPrice, district, state, pincode, availableOnly, discountedOnly, sortBy } = req.query;

      let query = `
        SELECT p.*, u.full_name as farmer_name, u.mobile_number as farmer_mobile,
               d.discount_percentage, d.discounted_price, d.start_date as disc_start, d.expiry_date as disc_expiry,
               (SELECT AVG(rating) FROM reviews WHERE reviews.farmer_id = p.farmer_id) as farmer_rating,
               (SELECT COUNT(*) FROM reviews WHERE reviews.farmer_id = p.farmer_id) as review_count
        FROM products p
        JOIN users u ON p.farmer_id = u.id
        LEFT JOIN discounts d ON p.id = d.product_id
        WHERE p.status = 'approved' AND u.status = 'active'
      `;
      const params: any[] = [];

      if (search) {
        query += ` AND (p.name LIKE ? OR p.category LIKE ? OR p.description LIKE ? OR u.full_name LIKE ? OR p.village LIKE ? OR p.district LIKE ? OR p.pincode LIKE ?)`;
        const s = `%${search}%`;
        params.push(s, s, s, s, s, s, s);
      }

      if (category && category !== 'All') {
        query += ` AND p.category = ?`;
        params.push(category);
      }

      if (minPrice) {
        query += ` AND COALESCE(d.discounted_price, p.original_price) >= ?`;
        params.push(Number(minPrice));
      }

      if (maxPrice) {
        query += ` AND COALESCE(d.discounted_price, p.original_price) <= ?`;
        params.push(Number(maxPrice));
      }

      if (district) {
        query += ` AND p.district LIKE ?`;
        params.push(`%${district}%`);
      }

      if (state) {
        query += ` AND p.state LIKE ?`;
        params.push(`%${state}%`);
      }

      if (pincode) {
        query += ` AND p.pincode = ?`;
        params.push(pincode);
      }

      if (availableOnly === 'true') {
        query += ` AND p.available_qty > 0`;
      }

      if (discountedOnly === 'true') {
        query += ` AND d.id IS NOT NULL`;
      }

      // Sorting
      if (sortBy === 'lowest_price') {
        query += ` ORDER BY COALESCE(d.discounted_price, p.original_price) ASC`;
      } else if (sortBy === 'highest_price') {
        query += ` ORDER BY COALESCE(d.discounted_price, p.original_price) DESC`;
      } else if (sortBy === 'highest_rating') {
        query += ` ORDER BY farmer_rating DESC NULLS LAST`;
      } else if (sortBy === 'biggest_discount') {
        query += ` ORDER BY d.discount_percentage DESC NULLS LAST`;
      } else {
        query += ` ORDER BY p.id DESC`;
      }

      const products = db.prepare(query).all(...params);
      res.json(products);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get Farmer Profile & Details
  app.get('/api/farmers/:id', (req, res) => {
    try {
      const farmerId = req.params.id;
      const farmer = db.prepare(`
        SELECT id, email, full_name, mobile_number, village_town, district, state, pincode, full_address, created_at,
               (SELECT AVG(rating) FROM reviews WHERE farmer_id = ?) as avg_rating,
               (SELECT COUNT(*) FROM reviews WHERE farmer_id = ?) as total_reviews
        FROM users WHERE id = ? AND role = 'farmer'
      `).get(farmerId, farmerId, farmerId);

      if (!farmer) {
        return res.status(404).json({ error: 'Farmer not found' });
      }

      const delivery = db.prepare('SELECT * FROM delivery_settings WHERE farmer_id = ?').get(farmerId);
      const products = db.prepare(`
        SELECT p.*, d.discount_percentage, d.discounted_price
        FROM products p
        LEFT JOIN discounts d ON p.id = d.product_id
        WHERE p.farmer_id = ? AND p.status = 'approved'
      `).all(farmerId);

      const reviews = db.prepare(`
        SELECT r.*, c.full_name as customer_name
        FROM reviews r
        JOIN users c ON r.customer_id = c.id
        WHERE r.farmer_id = ?
        ORDER BY r.id DESC
      `).all(farmerId);

      res.json({ farmer, delivery, products, reviews });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get Farmer's own products & stats
  app.get('/api/farmer/:id/dashboard', (req, res) => {
    try {
      const farmerId = req.params.id;
      const products = db.prepare(`
        SELECT p.*, d.discount_percentage, d.discounted_price, d.start_date, d.expiry_date
        FROM products p
        LEFT JOIN discounts d ON p.id = d.product_id
        WHERE p.farmer_id = ?
        ORDER BY p.id DESC
      `).all(farmerId);

      const stats = {
        total: products.length,
        available: products.filter((p: any) => p.available_qty > 0 && p.status === 'approved').length,
        outOfStock: products.filter((p: any) => p.available_qty === 0).length,
        discounted: products.filter((p: any) => p.discount_percentage > 0).length,
        pending: products.filter((p: any) => p.status === 'pending').length,
      };

      const delivery = db.prepare('SELECT * FROM delivery_settings WHERE farmer_id = ?').get(farmerId);

      const enquiries = db.prepare(`
        SELECT e.*, p.name as product_name, c.full_name as customer_name, c.mobile_number as customer_mobile
        FROM enquiries e
        JOIN products p ON e.product_id = p.id
        JOIN users c ON e.customer_id = c.id
        WHERE e.farmer_id = ?
        ORDER BY e.id DESC
      `).all(farmerId);

      const reviews = db.prepare(`
        SELECT r.*, c.full_name as customer_name
        FROM reviews r
        JOIN users c ON r.customer_id = c.id
        WHERE r.farmer_id = ?
        ORDER BY r.id DESC
      `).all(farmerId);

      const reports = db.prepare(`
        SELECT rep.*, p.name as product_name, c.full_name as customer_name
        FROM reports rep
        JOIN products p ON rep.product_id = p.id
        JOIN users c ON rep.customer_id = c.id
        WHERE p.farmer_id = ?
      `).all(farmerId);

      res.json({ stats, products, delivery, enquiries, reviews, reports });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Add Product
  app.post('/api/products', (req, res) => {
    try {
      const { farmer_id, name, category, description, image_url, original_price, available_qty, unit, harvest_date, village, district, state, pincode, delivery_available } = req.body;
      const actorResult = resolveActor(req, farmer_id);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Only farmers can add products.' });
      }
      if (!name || !String(name).trim() || !category) {
        return res.status(400).json({ error: 'Product name and category are required.' });
      }
      const priceNum = Number(original_price);
      const qtyNum = Number(available_qty);
      if (!Number.isFinite(priceNum) || priceNum <= 0 || !Number.isFinite(qtyNum) || qtyNum < 0) {
        return res.status(400).json({ error: 'Price must be positive and quantity cannot be negative.' });
      }

      // Guard against accidental duplicate submission within 5 seconds
      const recentDuplicate = db.prepare(`
        SELECT id FROM products
        WHERE farmer_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) AND category = ?
          AND datetime(created_at) >= datetime('now', '-5 seconds')
      `).get(actor.id, String(name), category);
      if (recentDuplicate) {
        return res.status(409).json({ error: 'This product was just added. Duplicate submission prevented.' });
      }

      const stmt = db.prepare(`
        INSERT INTO products (farmer_id, name, category, description, image_url, original_price, available_qty, unit, harvest_date, village, district, state, pincode, delivery_available, status, ai_verification_status, ai_verification_details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 'Direct Listing', 'Live camera upload.')
      `);
      
      const info = stmt.run(
        actor.id, String(name).trim(), category, description || '', image_url || '',
        priceNum, qtyNum, unit || 'kg',
        harvest_date || '', village || actor.village_town || '', district || actor.district || '', state || actor.state || '', pincode || actor.pincode || '',
        delivery_available !== undefined ? (delivery_available ? 1 : 0) : 1
      );

      res.json({ success: true, productId: info.lastInsertRowid, message: 'Product added successfully and published to marketplace.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update Product
  app.put('/api/products/:id', (req, res) => {
    try {
      const productId = Number(req.params.id);
      const { farmer_id, name, category, description, image_url, original_price, available_qty, unit, harvest_date, village, district, state, pincode, delivery_available } = req.body;
      const actorResult = resolveActor(req, farmer_id);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Only farmers can update products.' });
      }

      const existing = db.prepare('SELECT id, farmer_id FROM products WHERE id = ?').get(productId) as any;
      if (!existing) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      if (Number(existing.farmer_id) !== Number(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only edit your own products.' });
      }

      db.prepare(`
        UPDATE products SET name = ?, category = ?, description = ?, image_url = ?, original_price = ?, available_qty = ?, unit = ?, harvest_date = ?, village = ?, district = ?, state = ?, pincode = ?, delivery_available = ?
        WHERE id = ? AND farmer_id = ?
      `).run(name, category, description, image_url, Number(original_price), Number(available_qty), unit, harvest_date, village, district, state, pincode, delivery_available ? 1 : 0, productId, actor.id);

      res.json({ success: true, message: 'Product updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete Product (owner farmer only)
  app.delete('/api/products/:id', (req, res) => {
    try {
      const productId = Number(req.params.id);
      if (!Number.isInteger(productId) || productId <= 0) {
        return res.status(400).json({ error: 'Invalid product ID.' });
      }

      const providedFarmerId = req.body?.farmer_id ?? req.query?.farmer_id ?? req.headers['x-user-id'];
      const actorResult = resolveActor(req, providedFarmerId);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Permission denied. Only farmers can delete products.' });
      }

      const product = db.prepare('SELECT id, farmer_id, name FROM products WHERE id = ?').get(productId) as any;
      if (!product) {
        return res.status(404).json({ error: 'Product not found or already deleted.' });
      }
      if (Number(product.farmer_id) !== Number(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You cannot delete products belonging to another farmer.' });
      }

      const deleteProductTx = db.transaction((id: number, farmerId: number) => {
        db.prepare('DELETE FROM discounts WHERE product_id = ?').run(id);
        db.prepare('DELETE FROM reports WHERE product_id = ?').run(id);
        db.prepare('DELETE FROM enquiries WHERE product_id = ?').run(id);
        return db.prepare('DELETE FROM products WHERE id = ? AND farmer_id = ?').run(id, farmerId);
      });

      const result = deleteProductTx(productId, Number(actor.id));
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Product could not be deleted.' });
      }

      res.json({ success: true, deletedId: productId, message: `"${product.name}" deleted permanently.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to delete product.' });
    }
  });

  // Add or Update Discount
  app.post('/api/products/:id/discount', (req, res) => {
    try {
      const productId = Number(req.params.id);
      const { farmer_id, discount_percentage, discounted_price, start_date, expiry_date } = req.body;
      const actorResult = resolveActor(req, farmer_id);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const product = db.prepare('SELECT id, farmer_id FROM products WHERE id = ?').get(productId) as any;
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      if (Number(product.farmer_id) !== Number(actorResult.user.id)) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      const existing = db.prepare('SELECT id FROM discounts WHERE product_id = ?').get(productId);
      if (existing) {
        db.prepare(`
          UPDATE discounts SET discount_percentage = ?, discounted_price = ?, start_date = ?, expiry_date = ?
          WHERE product_id = ?
        `).run(Number(discount_percentage), Number(discounted_price), start_date, expiry_date, productId);
      } else {
        db.prepare(`
          INSERT INTO discounts (product_id, discount_percentage, discounted_price, start_date, expiry_date)
          VALUES (?, ?, ?, ?, ?)
        `).run(productId, Number(discount_percentage), Number(discounted_price), start_date, expiry_date);
      }

      res.json({ success: true, message: 'Discount applied successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Remove Discount
  app.delete('/api/products/:id/discount', (req, res) => {
    try {
      const productId = Number(req.params.id);
      const providedFarmerId = req.body?.farmer_id ?? req.query?.farmer_id ?? req.headers['x-user-id'];
      const actorResult = resolveActor(req, providedFarmerId);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const product = db.prepare('SELECT id, farmer_id FROM products WHERE id = ?').get(productId) as any;
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      if (Number(product.farmer_id) !== Number(actorResult.user.id)) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      db.prepare('DELETE FROM discounts WHERE product_id = ?').run(productId);
      res.json({ success: true, message: 'Discount removed successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update Delivery Settings
  app.put('/api/farmer/:id/delivery', (req, res) => {
    try {
      const farmerId = Number(req.params.id);
      const actorResult = resolveActor(req, farmerId);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      if (actorResult.user.role !== 'farmer' || Number(actorResult.user.id) !== farmerId) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      const { home_delivery, farm_pickup, charge_per_km, max_delivery_distance, estimated_delivery_days, min_order_qty, instructions } = req.body;

      const existing = db.prepare('SELECT id FROM delivery_settings WHERE farmer_id = ?').get(farmerId);
      if (existing) {
        db.prepare(`
          UPDATE delivery_settings SET home_delivery = ?, farm_pickup = ?, charge_per_km = ?, max_delivery_distance = ?, estimated_delivery_days = ?, min_order_qty = ?, instructions = ?
          WHERE farmer_id = ?
        `).run(home_delivery ? 1 : 0, farm_pickup ? 1 : 0, Number(charge_per_km), Number(max_delivery_distance), Number(estimated_delivery_days), Number(min_order_qty || 1), instructions || '', farmerId);
      } else {
        db.prepare(`
          INSERT INTO delivery_settings (farmer_id, home_delivery, farm_pickup, charge_per_km, max_delivery_distance, estimated_delivery_days, min_order_qty, instructions)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(farmerId, home_delivery ? 1 : 0, farm_pickup ? 1 : 0, Number(charge_per_km), Number(max_delivery_distance), Number(estimated_delivery_days), Number(min_order_qty || 1), instructions || '');
      }

      res.json({ success: true, message: 'Delivery settings updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Enquiries / Orders (Checkout)
  app.post('/api/enquiries', (req, res) => {
    try {
      const { product_id, customer_id, farmer_id, quantity, delivery_type, delivery_address, estimated_product_cost, estimated_delivery_charge, total_cost, message } = req.body;
      const actorResult = resolveActor(req, customer_id);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'customer') {
        return res.status(403).json({ error: 'Only customers can place orders.' });
      }

      const qty = Number(quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ error: 'Quantity must be greater than zero.' });
      }
      if (!['home', 'pickup'].includes(delivery_type)) {
        return res.status(400).json({ error: 'Invalid delivery option.' });
      }

      const placeOrderTx = db.transaction(() => {
        const product = db.prepare('SELECT id, farmer_id, available_qty, name, status FROM products WHERE id = ?').get(Number(product_id)) as any;
        if (!product) {
          throw Object.assign(new Error('Product not found'), { statusCode: 404 });
        }
        if (product.status !== 'approved') {
          throw Object.assign(new Error('Product is not available for ordering'), { statusCode: 400 });
        }
        if (product.available_qty < qty) {
          throw Object.assign(new Error(`Insufficient stock! Only ${product.available_qty} available for ${product.name}.`), { statusCode: 400 });
        }

        // Guard against accidental duplicate order submission within 3 seconds
        const recentDuplicate = db.prepare(`
          SELECT id FROM enquiries
          WHERE customer_id = ? AND product_id = ? AND quantity = ? AND delivery_type = ? AND status = 'Pending'
            AND datetime(created_at) >= datetime('now', '-3 seconds')
        `).get(actor.id, product.id, qty, delivery_type);
        if (recentDuplicate) {
          throw Object.assign(new Error('Order already submitted. Please check your orders.'), { statusCode: 409 });
        }

        // Deduct quantity from available stock atomically
        db.prepare('UPDATE products SET available_qty = ROUND(available_qty - ?, 4) WHERE id = ?').run(qty, product.id);

        const stmt = db.prepare(`
          INSERT INTO enquiries (product_id, customer_id, farmer_id, quantity, delivery_type, delivery_address, estimated_product_cost, estimated_delivery_charge, total_cost, message, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
        `);
        const info = stmt.run(
          product.id, actor.id, Number(farmer_id || product.farmer_id), qty,
          delivery_type, delivery_address || '',
          Number(estimated_product_cost), Number(estimated_delivery_charge || 0),
          Number(total_cost), message || ''
        );

        return info.lastInsertRowid;
      });

      const enquiryId = placeOrderTx();
      res.json({ success: true, enquiryId, message: 'Order placed successfully! Stock updated.' });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ error: err.message });
    }
  });

  app.get('/api/enquiries/customer/:id', (req, res) => {
    try {
      const customerId = Number(req.params.id);
      const enquiries = db.prepare(`
        SELECT e.*, p.name as product_name, p.unit, p.image_url, u.full_name as farmer_name, u.mobile_number as farmer_mobile, u.village_town as farmer_village, u.district as farmer_district
        FROM enquiries e
        JOIN products p ON e.product_id = p.id
        JOIN users u ON e.farmer_id = u.id
        WHERE e.customer_id = ?
        ORDER BY e.id DESC
      `).all(customerId);
      res.json(enquiries);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Cancel Order (Customer only, cannot cancel Delivered orders)
  app.put('/api/enquiries/:id/cancel', (req, res) => {
    try {
      const enquiryId = Number(req.params.id);
      if (!Number.isInteger(enquiryId) || enquiryId <= 0) {
        return res.status(400).json({ error: 'Invalid order ID.' });
      }

      const providedCustomerId = req.body?.customer_id ?? req.query?.customer_id ?? req.headers['x-user-id'];
      const actorResult = resolveActor(req, providedCustomerId);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'customer') {
        return res.status(403).json({ error: 'Permission denied. Only customers can cancel their orders.' });
      }

      const enquiry = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enquiryId) as any;
      if (!enquiry) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (Number(enquiry.customer_id) !== Number(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only cancel your own orders.' });
      }
      if (enquiry.status === 'Delivered') {
        return res.status(400).json({ error: 'Cannot cancel an order that has already been delivered.' });
      }
      if (enquiry.status === 'Cancelled') {
        return res.status(400).json({ error: 'This order is already cancelled.' });
      }
      if (enquiry.status === 'Rejected') {
        return res.status(400).json({ error: 'Rejected orders cannot be cancelled.' });
      }

      const cancelOrderTx = db.transaction(() => {
        const updateRes = db.prepare("UPDATE enquiries SET status = 'Cancelled' WHERE id = ? AND customer_id = ? AND status NOT IN ('Delivered', 'Cancelled', 'Rejected')").run(enquiryId, actor.id);
        if (updateRes.changes === 0) {
          throw Object.assign(new Error('Order could not be cancelled because its status changed.'), { statusCode: 400 });
        }
        db.prepare('UPDATE products SET available_qty = ROUND(available_qty + ?, 4) WHERE id = ?').run(enquiry.quantity, enquiry.product_id);
        return db.prepare(`
          SELECT e.*, p.name as product_name, p.unit, p.image_url, u.full_name as farmer_name, u.mobile_number as farmer_mobile, u.village_town as farmer_village, u.district as farmer_district
          FROM enquiries e
          JOIN products p ON e.product_id = p.id
          JOIN users u ON e.farmer_id = u.id
          WHERE e.id = ?
        `).get(enquiryId);
      });

      const updatedOrder = cancelOrderTx();
      res.json({ success: true, message: 'Order cancelled successfully.', order: updatedOrder });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ error: err.message || 'Failed to cancel order.' });
    }
  });

  // Update Order Status (Farmer only; cannot process/deliver Cancelled orders)
  app.put('/api/enquiries/:id/status', (req, res) => {
    try {
      const enquiryId = Number(req.params.id);
      if (!Number.isInteger(enquiryId) || enquiryId <= 0) {
        return res.status(400).json({ error: 'Invalid order ID.' });
      }

      const { farmer_id, status, final_price, final_delivery_charge, estimated_days } = req.body;
      const actorResult = resolveActor(req, farmer_id ?? req.headers['x-user-id']);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Permission denied. Only farmers can update order status.' });
      }

      const enquiry = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enquiryId) as any;
      if (!enquiry) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (Number(enquiry.farmer_id) !== Number(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only manage orders for your own products.' });
      }

      if (enquiry.status === 'Cancelled') {
        return res.status(400).json({ error: 'Cancelled orders cannot be processed or delivered.' });
      }
      if (enquiry.status === 'Delivered') {
        return res.status(400).json({ error: 'Delivered orders are already completed and cannot be modified.' });
      }
      if (enquiry.status === 'Rejected') {
        return res.status(400).json({ error: 'Rejected orders cannot be processed.' });
      }

      const allowedFarmerStatuses = ['Pending', 'Accepted', 'Preparing', 'Out for Delivery', 'Delivered', 'Rejected'];
      if (!allowedFarmerStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid order status update.' });
      }

      const updateStatusTx = db.transaction(() => {
        db.prepare(`
          UPDATE enquiries SET status = ?, final_price = ?, final_delivery_charge = ?, estimated_days = ?
          WHERE id = ? AND farmer_id = ?
        `).run(
          status,
          final_price !== undefined && final_price !== null ? Number(final_price) : null,
          final_delivery_charge !== undefined && final_delivery_charge !== null ? Number(final_delivery_charge) : null,
          estimated_days !== undefined && estimated_days !== null ? Number(estimated_days) : null,
          enquiryId,
          actor.id
        );

        // If farmer rejects an active order, restore reserved stock
        if (status === 'Rejected') {
          db.prepare('UPDATE products SET available_qty = ROUND(available_qty + ?, 4) WHERE id = ?').run(enquiry.quantity, enquiry.product_id);
        }
      });

      updateStatusTx();
      res.json({ success: true, message: 'Order status updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete enquiry / order record permanently (Customer only, completed/cancelled/rejected orders)
  app.delete('/api/enquiries/:id', (req, res) => {
    try {
      const enquiryId = Number(req.params.id);
      const providedCustomerId = req.body?.customer_id ?? req.query?.customer_id ?? req.headers['x-user-id'];
      const actorResult = resolveActor(req, providedCustomerId);
      if (actorResult.error) {
        return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      }
      const actor = actorResult.user;
      if (actor.role !== 'customer') {
        return res.status(403).json({ error: 'Only customers can remove orders from their history.' });
      }

      const enquiry = db.prepare('SELECT id, customer_id, status FROM enquiries WHERE id = ?').get(enquiryId) as any;
      if (!enquiry) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (Number(enquiry.customer_id) !== Number(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only remove your own orders.' });
      }
      if (!['Delivered', 'Cancelled', 'Rejected'].includes(enquiry.status)) {
        return res.status(400).json({ error: 'Active orders must be cancelled or delivered before removing from history.' });
      }

      db.prepare('DELETE FROM enquiries WHERE id = ? AND customer_id = ?').run(enquiryId, actor.id);
      res.json({ success: true, message: 'Order removed permanently' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reviews & Ratings
  app.post('/api/reviews', (req, res) => {
    try {
      const { farmer_id, customer_id, product_id, rating, comment, is_verified_purchase } = req.body;
      if (!farmer_id || !customer_id || !rating) {
        return res.status(400).json({ error: 'Missing review details' });
      }

      // Check duplicate review for same customer & farmer/product
      const existing = db.prepare('SELECT id FROM reviews WHERE customer_id = ? AND farmer_id = ? AND (product_id = ? OR ? IS NULL)').get(customer_id, farmer_id, product_id || null, product_id || null);
      if (existing) {
        return res.status(400).json({ error: 'You have already reviewed this farmer/product.' });
      }

      db.prepare(`
        INSERT INTO reviews (farmer_id, customer_id, product_id, rating, comment, is_verified_purchase)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(farmer_id, customer_id, product_id || null, Number(rating), comment || '', is_verified_purchase ? 1 : 0);

      res.json({ success: true, message: 'Review submitted successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Report Product
  app.post('/api/reports', (req, res) => {
    try {
      const { product_id, customer_id, reason, details } = req.body;
      db.prepare(`
        INSERT INTO reports (product_id, customer_id, reason, details)
        VALUES (?, ?, ?, ?)
      `).run(product_id, customer_id, reason, details || '');
      res.json({ success: true, message: 'Report submitted. Administrator will investigate.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Admin Dashboard Endpoints ---
  app.get('/api/admin/dashboard', (req, res) => {
    try {
      const stats = {
        totalFarmers: (db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'farmer'").get() as any).count,
        totalCustomers: (db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'customer'").get() as any).count,
        totalProducts: (db.prepare("SELECT COUNT(*) as count FROM products").get() as any).count,
        pendingProducts: (db.prepare("SELECT COUNT(*) as count FROM products WHERE status = 'pending'").get() as any).count,
        approvedProducts: (db.prepare("SELECT COUNT(*) as count FROM products WHERE status = 'approved'").get() as any).count,
        rejectedProducts: (db.prepare("SELECT COUNT(*) as count FROM products WHERE status = 'rejected'").get() as any).count,
        reportedProducts: (db.prepare("SELECT COUNT(*) as count FROM reports WHERE status = 'Pending'").get() as any).count,
        totalEnquiries: (db.prepare("SELECT COUNT(*) as count FROM enquiries").get() as any).count,
      };

      const pendingProducts = db.prepare(`
        SELECT p.*, u.full_name as farmer_name, u.mobile_number as farmer_mobile, u.village_town as farmer_village
        FROM products p
        JOIN users u ON p.farmer_id = u.id
        WHERE p.status = 'pending'
        ORDER BY p.id DESC
      `).all();

      const users = db.prepare(`
        SELECT id, email, role, full_name, mobile_number, village_town, district, state, status, created_at
        FROM users WHERE role != 'admin'
        ORDER BY id DESC
      `).all();

      const reports = db.prepare(`
        SELECT rep.*, p.name as product_name, p.image_url, u.full_name as farmer_name, c.full_name as customer_name
        FROM reports rep
        JOIN products p ON rep.product_id = p.id
        JOIN users u ON p.farmer_id = u.id
        JOIN users c ON rep.customer_id = c.id
        ORDER BY rep.id DESC
      `).all();

      const reviews = db.prepare(`
        SELECT r.*, f.full_name as farmer_name, c.full_name as customer_name
        FROM reviews r
        JOIN users f ON r.farmer_id = f.id
        JOIN users c ON r.customer_id = c.id
        ORDER BY r.id DESC
      `).all();

      res.json({ stats, pendingProducts, users, reports, reviews });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: Approve or Reject Product
  app.put('/api/admin/products/:id/status', (req, res) => {
    try {
      const { status } = req.body; // 'approved' or 'rejected'
      db.prepare('UPDATE products SET status = ? WHERE id = ?').run(status, req.params.id);
      res.json({ success: true, message: `Product ${status} successfully` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: Suspend or Activate User
  app.put('/api/admin/users/:id/status', (req, res) => {
    try {
      const { status } = req.body; // 'active' or 'suspended'
      db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, req.params.id);
      res.json({ success: true, message: `User status updated to ${status}` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: Resolve Report
  app.put('/api/admin/reports/:id', (req, res) => {
    try {
      const { status } = req.body; // 'Resolved' or 'Dismissed'
      db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
      res.json({ success: true, message: 'Report updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: Delete Review
  app.delete('/api/admin/reviews/:id', (req, res) => {
    try {
      db.prepare('DELETE FROM reviews WHERE id = ?').run(req.params.id);
      res.json({ success: true, message: 'Review deleted by admin' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Vite middleware in dev
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
