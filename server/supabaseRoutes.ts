import express from 'express';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseRouterConfig {
  supabaseUrl: string;
  supabaseServiceKey: string;
  supabaseAnonKey: string;
}

const SESSION_COOKIE = 'fc_session';
const RESET_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function parseCookies(cookieHeader?: string): Record<string, string> {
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
}

function isHttpsRequest(req: express.Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function buildCookieString(value: string, maxAgeSeconds: number, req: express.Request): string {
  const base = `${SESSION_COOKIE}=${encodeURIComponent(value)}; HttpOnly; Path=/; Max-Age=${maxAgeSeconds}`;
  if (isHttpsRequest(req)) {
    return `${base}; Secure; SameSite=None; Partitioned`;
  }
  return `${base}; SameSite=Lax`;
}

function verifyCsrfForCookieMutation(req: express.Request): boolean {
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
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }
  // Legacy plaintext compatibility for pre-existing seeded accounts
  return password === stored;
}

function sanitizeUser(user: any) {
  if (!user) return null;
  const { password: _, ...rest } = user;
  return rest;
}

function createResetToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + 15 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', RESET_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyResetToken(token: string, expectedEmail: string): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', RESET_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.email === expectedEmail && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function createSupabaseRouter(config: SupabaseRouterConfig): express.Router {
  const router = express.Router();

  const supabaseAdmin: SupabaseClient = createClient(config.supabaseUrl, config.supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const supabasePublic: SupabaseClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let seededChecked = false;
  async function ensureSeedDataIfEmpty() {
    if (seededChecked) return;
    seededChecked = true;
    try {
      const { count, error } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true });
      if (error || (count ?? 0) > 0) return;

      const demoUsers = [
        {
          email: 'admin@farmconnect.com',
          password: hashPassword('admin123'),
          role: 'admin',
          full_name: 'System Administrator',
          mobile_number: '9876543210',
          village_town: 'Central Admin',
          district: 'Pune',
          state: 'Maharashtra',
          pincode: '411001',
          full_address: 'HQ Pune',
          status: 'active',
        },
        {
          email: 'ramesh@farmer.com',
          password: hashPassword('farmer123'),
          role: 'farmer',
          full_name: 'Ramesh Kumar',
          mobile_number: '9822113344',
          village_town: 'Wagholi',
          district: 'Pune',
          state: 'Maharashtra',
          pincode: '412207',
          full_address: 'Green Valley Farm, Wagholi, Pune',
          status: 'active',
        },
        {
          email: 'sunita@farmer.com',
          password: hashPassword('farmer123'),
          role: 'farmer',
          full_name: 'Sunita Patil',
          mobile_number: '9765432109',
          village_town: 'Ozar',
          district: 'Nashik',
          state: 'Maharashtra',
          pincode: '422206',
          full_address: 'Patil Agro Fields, Ozar, Nashik',
          status: 'active',
        },
        {
          email: 'customer@gmail.com',
          password: hashPassword('customer123'),
          role: 'customer',
          full_name: 'Amit Sharma',
          mobile_number: '9988776655',
          village_town: 'Koregaon Park',
          district: 'Pune',
          state: 'Maharashtra',
          pincode: '411001',
          full_address: 'Flat 402, Greenwoods, Koregaon Park',
          status: 'active',
        },
      ];

      for (const u of demoUsers) {
        const rawPw = u.role === 'admin' ? 'admin123' : u.role === 'farmer' ? 'farmer123' : 'customer123';
        await supabaseAdmin.auth.admin
          .createUser({
            email: u.email,
            password: rawPw,
            email_confirm: true,
            user_metadata: { role: u.role, full_name: u.full_name, mobile_number: u.mobile_number },
          })
          .catch(() => null);

        const { data: inserted } = await supabaseAdmin.from('users').insert(u).select().single();
        if (inserted && u.role === 'farmer') {
          await supabaseAdmin.from('delivery_settings').insert({
            farmer_id: inserted.id,
            home_delivery: 1,
            farm_pickup: 1,
            charge_per_km: u.email.startsWith('ramesh') ? 12 : 15,
            max_delivery_distance: u.email.startsWith('ramesh') ? 30 : 45,
            estimated_delivery_days: u.email.startsWith('ramesh') ? 1 : 2,
            instructions: u.email.startsWith('ramesh')
              ? 'Please ensure gate is accessible for delivery bike.'
              : 'Contact before arrival.',
          });
        }
      }
    } catch {
      // Ignore seed race conditions
    }
  }

  async function getSessionUser(req: express.Request): Promise<any | null> {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    if (!token) return null;

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user?.email) return null;

    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, role, full_name, mobile_number, village_town, district, state, pincode, full_address, status, created_at')
      .eq('email', data.user.email.toLowerCase())
      .maybeSingle();

    if (!dbUser || dbUser.status === 'suspended') return null;
    return dbUser;
  }

  async function resolveActor(
    req: express.Request,
    fallbackActorId?: any
  ): Promise<{ user: any | null; error?: { status: number; message: string } }> {
    const sessionUser = await getSessionUser(req);
    if (sessionUser) {
      if (!verifyCsrfForCookieMutation(req)) {
        return { user: null, error: { status: 403, message: 'Invalid request origin.' } };
      }
      if (
        fallbackActorId !== undefined &&
        fallbackActorId !== null &&
        fallbackActorId !== '' &&
        String(fallbackActorId) !== String(sessionUser.id)
      ) {
        return { user: null, error: { status: 403, message: 'Permission denied. Authenticated user mismatch.' } };
      }
      return { user: sessionUser };
    }

    if (fallbackActorId === undefined || fallbackActorId === null || fallbackActorId === '') {
      return { user: null, error: { status: 401, message: 'Authentication required. Please sign in.' } };
    }

    const parsedId = /^\d+$/.test(String(fallbackActorId)) ? Number(fallbackActorId) : String(fallbackActorId);
    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('id, email, role, full_name, mobile_number, village_town, district, state, pincode, full_address, status, created_at')
      .eq('id', parsedId)
      .maybeSingle();

    if (!dbUser) {
      return { user: null, error: { status: 401, message: 'User account not found.' } };
    }
    if (dbUser.status === 'suspended') {
      return { user: null, error: { status: 403, message: 'Your account has been suspended.' } };
    }
    return { user: dbUser };
  }

  async function requireAdmin(req: express.Request): Promise<{ user: any | null; error?: { status: number; message: string } }> {
    const actorResult = await resolveActor(req, req.headers['x-user-id']);
    if (actorResult.error) return actorResult;
    if (actorResult.user?.role !== 'admin') {
      return { user: null, error: { status: 403, message: 'Administrator access required.' } };
    }
    return actorResult;
  }

  // Session restore
  router.get('/auth/session', async (req, res) => {
    try {
      await ensureSeedDataIfEmpty();
      const user = await getSessionUser(req);
      res.json({ user: user || null });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Logout
  router.post('/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', buildCookieString('', 0, req));
    res.json({ success: true });
  });

  // Register (Farmer & Customer)
  router.post('/auth/register', async (req, res) => {
    let createdAuthId: string | null = null;
    try {
      await ensureSeedDataIfEmpty();
      const {
        email,
        password,
        role,
        full_name,
        mobile_number,
        village_town,
        district,
        state,
        pincode,
        full_address,
      } = req.body;

      const normalizedEmail = String(email || '').trim().toLowerCase();
      const rawPassword = String(password || '');

      if (!normalizedEmail || !rawPassword || !role || !full_name || !mobile_number) {
        return res.status(400).json({ error: 'Missing required registration fields' });
      }
      if (!['farmer', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid registration role' });
      }
      if (rawPassword.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      }

      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existingUser) {
        return res.status(400).json({ error: 'Email is already registered. Please login.' });
      }

      // 1. Create confirmed Supabase Auth user
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: rawPassword,
        email_confirm: true,
        user_metadata: {
          role,
          full_name: String(full_name).trim(),
          mobile_number: String(mobile_number).trim(),
        },
      });

      if (authError) {
        const msg = authError.message || 'Unable to register user with authentication provider.';
        if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered')) {
          return res.status(400).json({ error: 'Email is already registered. Please login.' });
        }
        return res.status(400).json({ error: msg });
      }

      createdAuthId = authData.user?.id || null;

      // 2. Store profile in public.users according to existing database structure
      const { data: insertedUser, error: insertError } = await supabaseAdmin
        .from('users')
        .insert({
          email: normalizedEmail,
          password: hashPassword(rawPassword),
          role,
          full_name: String(full_name).trim(),
          mobile_number: String(mobile_number).trim(),
          village_town: village_town || '',
          district: district || '',
          state: state || '',
          pincode: pincode || '',
          full_address: full_address || '',
          status: 'active',
        })
        .select('id, email, role, full_name, mobile_number, village_town, district, state, pincode, full_address, status, created_at')
        .single();

      if (insertError || !insertedUser) {
        if (createdAuthId) {
          await supabaseAdmin.auth.admin.deleteUser(createdAuthId).catch(() => null);
        }
        return res.status(500).json({ error: insertError?.message || 'Failed to save user profile to database.' });
      }

      // 3. Create default delivery settings for farmers
      if (role === 'farmer') {
        const { error: delError } = await supabaseAdmin.from('delivery_settings').insert({
          farmer_id: insertedUser.id,
          home_delivery: 1,
          farm_pickup: 1,
          charge_per_km: 10.0,
          max_delivery_distance: 40.0,
          estimated_delivery_days: 2,
          min_order_qty: 1.0,
          instructions: '',
        });
        if (delError) {
          console.error('Delivery settings creation warning:', delError.message);
        }
      }

      // 4. Sign in to obtain Supabase session token for HttpOnly cookie
      const { data: signInData } = await supabasePublic.auth.signInWithPassword({
        email: normalizedEmail,
        password: rawPassword,
      });

      if (signInData?.session?.access_token) {
        res.setHeader('Set-Cookie', buildCookieString(signInData.session.access_token, 7 * 24 * 60 * 60, req));
      }

      res.json({ success: true, user: insertedUser });
    } catch (err: any) {
      if (createdAuthId) {
        await supabaseAdmin.auth.admin.deleteUser(createdAuthId).catch(() => null);
      }
      res.status(500).json({ error: err.message || 'Registration failed.' });
    }
  });

  // Login
  router.post('/auth/login', async (req, res) => {
    try {
      await ensureSeedDataIfEmpty();
      const { email, password, role } = req.body;
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const rawPassword = String(password || '');

      if (!normalizedEmail || !rawPassword) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      let { data: dbUser } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('email', normalizedEmail)
        .maybeSingle();

      // Primary path: Supabase Auth password verification
      const { data: authSignIn, error: authErr } = await supabasePublic.auth.signInWithPassword({
        email: normalizedEmail,
        password: rawPassword,
      });

      let activeAccessToken = authSignIn?.session?.access_token || null;

      if (authErr || !activeAccessToken) {
        // Fallback for pre-existing rows in public.users created before Supabase Auth sync
        if (dbUser && verifyPassword(rawPassword, dbUser.password)) {
          const { data: createdAuth } = await supabaseAdmin.auth.admin.createUser({
            email: normalizedEmail,
            password: rawPassword,
            email_confirm: true,
            user_metadata: { role: dbUser.role, full_name: dbUser.full_name, mobile_number: dbUser.mobile_number },
          });
          if (createdAuth?.user) {
            await supabaseAdmin
              .from('users')
              .update({ password: hashPassword(rawPassword) })
              .eq('id', dbUser.id);
          }
          const retrySignIn = await supabasePublic.auth.signInWithPassword({
            email: normalizedEmail,
            password: rawPassword,
          });
          activeAccessToken = retrySignIn.data?.session?.access_token || null;
        }
      }

      if (!activeAccessToken && !dbUser) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      if (!activeAccessToken) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      // If user existed in Supabase Auth without a public.users profile row, create it
      if (!dbUser && authSignIn?.user) {
        const meta = authSignIn.user.user_metadata || {};
        const fallbackRole = ['farmer', 'customer', 'admin'].includes(meta.role) ? meta.role : 'customer';
        const { data: createdProfile } = await supabaseAdmin
          .from('users')
          .insert({
            email: normalizedEmail,
            password: hashPassword(rawPassword),
            role: fallbackRole,
            full_name: meta.full_name || normalizedEmail.split('@')[0],
            mobile_number: meta.mobile_number || '',
            status: 'active',
          })
          .select('*')
          .single();
        dbUser = createdProfile;
      }

      if (!dbUser) {
        return res.status(401).json({ error: 'User profile not found.' });
      }

      if (dbUser.status === 'suspended') {
        return res.status(403).json({ error: 'Your account has been suspended by the administrator.' });
      }

      if (role && dbUser.role !== role) {
        return res.status(403).json({ error: `This account is registered as a ${dbUser.role}, not a ${role}.` });
      }

      res.setHeader('Set-Cookie', buildCookieString(activeAccessToken, 7 * 24 * 60 * 60, req));
      res.json({ success: true, user: sanitizeUser(dbUser) });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Login failed.' });
    }
  });

  // Forgot password
  router.post('/auth/forgot-password', async (req, res) => {
    try {
      const normalizedEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!normalizedEmail) {
        return res.status(400).json({ error: 'Email address is required' });
      }

      const { data: user } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (!user) {
        return res.status(404).json({ error: 'Registered email not found in system' });
      }

      const resetToken = createResetToken(normalizedEmail);
      res.json({
        success: true,
        message: `Password reset link successfully sent to registered email: ${normalizedEmail}`,
        resetToken,
        simulatedEmailNotice: `[Password Reset Token for ${normalizedEmail}]: ${resetToken}`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reset password
  router.post('/auth/reset-password', async (req, res) => {
    try {
      const normalizedEmail = String(req.body?.email || '').trim().toLowerCase();
      const token = String(req.body?.token || '');
      const newPassword = String(req.body?.newPassword || '');

      if (!normalizedEmail || !token || !newPassword) {
        return res.status(400).json({ error: 'Email, token, and new password are required' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      }
      if (!verifyResetToken(token, normalizedEmail)) {
        return res.status(400).json({ error: 'Invalid or expired password reset token.' });
      }

      const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const authUser = listData?.users?.find((u) => (u.email || '').toLowerCase() === normalizedEmail);
      if (authUser) {
        await supabaseAdmin.auth.admin.updateUserById(authUser.id, { password: newPassword });
      }

      await supabaseAdmin
        .from('users')
        .update({ password: hashPassword(newPassword) })
        .eq('email', normalizedEmail);

      res.json({ success: true, message: 'Password reset successfully. You can now sign in with your new password.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get all approved products with filters
  router.get('/products', async (req, res) => {
    try {
      const { search, category, minPrice, maxPrice, district, state, pincode, availableOnly, discountedOnly, sortBy } = req.query;

      const [prodRes, userRes, discRes, revRes] = await Promise.all([
        supabaseAdmin.from('products').select('*').eq('status', 'approved').order('id', { ascending: false }),
        supabaseAdmin.from('users').select('id, full_name, mobile_number, status'),
        supabaseAdmin.from('discounts').select('*'),
        supabaseAdmin.from('reviews').select('farmer_id, rating'),
      ]);

      if (prodRes.error) throw prodRes.error;

      const userMap = new Map<string, any>();
      (userRes.data || []).forEach((u: any) => userMap.set(String(u.id), u));

      const discMap = new Map<string, any>();
      (discRes.data || []).forEach((d: any) => discMap.set(String(d.product_id), d));

      const ratingStats = new Map<string, { sum: number; count: number }>();
      (revRes.data || []).forEach((r: any) => {
        const key = String(r.farmer_id);
        const cur = ratingStats.get(key) || { sum: 0, count: 0 };
        cur.sum += Number(r.rating || 0);
        cur.count += 1;
        ratingStats.set(key, cur);
      });

      let products = (prodRes.data || [])
        .map((p: any) => {
          const farmer = userMap.get(String(p.farmer_id));
          if (!farmer || farmer.status !== 'active') return null;
          const disc = discMap.get(String(p.id));
          const rat = ratingStats.get(String(p.farmer_id));
          return {
            ...p,
            farmer_name: farmer.full_name,
            farmer_mobile: farmer.mobile_number,
            discount_percentage: disc?.discount_percentage ?? null,
            discounted_price: disc?.discounted_price ?? null,
            disc_start: disc?.start_date ?? null,
            disc_expiry: disc?.expiry_date ?? null,
            farmer_rating: rat && rat.count > 0 ? rat.sum / rat.count : null,
            review_count: rat ? rat.count : 0,
          };
        })
        .filter(Boolean) as any[];

      if (search) {
        const s = String(search).toLowerCase();
        products = products.filter((p) =>
          [p.name, p.category, p.description, p.farmer_name, p.village, p.district, p.pincode]
            .some((v) => String(v || '').toLowerCase().includes(s))
        );
      }
      if (category && category !== 'All') {
        products = products.filter((p) => p.category === category);
      }
      if (minPrice) {
        const minP = Number(minPrice);
        products = products.filter((p) => Number(p.discounted_price ?? p.original_price) >= minP);
      }
      if (maxPrice) {
        const maxP = Number(maxPrice);
        products = products.filter((p) => Number(p.discounted_price ?? p.original_price) <= maxP);
      }
      if (district) {
        const d = String(district).toLowerCase();
        products = products.filter((p) => String(p.district || '').toLowerCase().includes(d));
      }
      if (state) {
        const st = String(state).toLowerCase();
        products = products.filter((p) => String(p.state || '').toLowerCase().includes(st));
      }
      if (pincode) {
        products = products.filter((p) => String(p.pincode || '') === String(pincode));
      }
      if (availableOnly === 'true') {
        products = products.filter((p) => Number(p.available_qty) > 0);
      }
      if (discountedOnly === 'true') {
        products = products.filter((p) => p.discount_percentage && Number(p.discount_percentage) > 0);
      }

      if (sortBy === 'lowest_price') {
        products.sort((a, b) => Number(a.discounted_price ?? a.original_price) - Number(b.discounted_price ?? b.original_price));
      } else if (sortBy === 'highest_price') {
        products.sort((a, b) => Number(b.discounted_price ?? b.original_price) - Number(a.discounted_price ?? a.original_price));
      } else if (sortBy === 'highest_rating') {
        products.sort((a, b) => (b.farmer_rating ?? -1) - (a.farmer_rating ?? -1));
      } else if (sortBy === 'biggest_discount') {
        products.sort((a, b) => (b.discount_percentage ?? -1) - (a.discount_percentage ?? -1));
      }

      res.json(products);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Farmer public profile & delivery details
  router.get('/farmers/:id', async (req, res) => {
    try {
      const farmerId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const [farmerRes, delRes, prodRes, discRes, revRes, usersRes] = await Promise.all([
        supabaseAdmin
          .from('users')
          .select('id, email, full_name, mobile_number, village_town, district, state, pincode, full_address, created_at')
          .eq('id', farmerId)
          .eq('role', 'farmer')
          .maybeSingle(),
        supabaseAdmin.from('delivery_settings').select('*').eq('farmer_id', farmerId).maybeSingle(),
        supabaseAdmin.from('products').select('*').eq('farmer_id', farmerId).eq('status', 'approved'),
        supabaseAdmin.from('discounts').select('*'),
        supabaseAdmin.from('reviews').select('*').eq('farmer_id', farmerId).order('id', { ascending: false }),
        supabaseAdmin.from('users').select('id, full_name'),
      ]);

      if (!farmerRes.data) {
        return res.status(404).json({ error: 'Farmer not found' });
      }

      const reviewsList = revRes.data || [];
      const avgRating =
        reviewsList.length > 0
          ? reviewsList.reduce((acc: number, r: any) => acc + Number(r.rating || 0), 0) / reviewsList.length
          : null;

      const discMap = new Map<string, any>();
      (discRes.data || []).forEach((d: any) => discMap.set(String(d.product_id), d));

      const userMap = new Map<string, string>();
      (usersRes.data || []).forEach((u: any) => userMap.set(String(u.id), u.full_name));

      const products = (prodRes.data || []).map((p: any) => {
        const d = discMap.get(String(p.id));
        return {
          ...p,
          discount_percentage: d?.discount_percentage ?? null,
          discounted_price: d?.discounted_price ?? null,
        };
      });

      const reviews = reviewsList.map((r: any) => ({
        ...r,
        customer_name: userMap.get(String(r.customer_id)) || 'Customer',
      }));

      res.json({
        farmer: {
          ...farmerRes.data,
          avg_rating: avgRating,
          total_reviews: reviewsList.length,
        },
        delivery: delRes.data || null,
        products,
        reviews,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Farmer dashboard
  router.get('/farmer/:id/dashboard', async (req, res) => {
    try {
      const farmerId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const [prodRes, discRes, delRes, enqRes, revRes, repRes, usersRes] = await Promise.all([
        supabaseAdmin.from('products').select('*').eq('farmer_id', farmerId).order('id', { ascending: false }),
        supabaseAdmin.from('discounts').select('*'),
        supabaseAdmin.from('delivery_settings').select('*').eq('farmer_id', farmerId).maybeSingle(),
        supabaseAdmin.from('enquiries').select('*').eq('farmer_id', farmerId).order('id', { ascending: false }),
        supabaseAdmin.from('reviews').select('*').eq('farmer_id', farmerId).order('id', { ascending: false }),
        supabaseAdmin.from('reports').select('*'),
        supabaseAdmin.from('users').select('id, full_name, mobile_number'),
      ]);

      const discMap = new Map<string, any>();
      (discRes.data || []).forEach((d: any) => discMap.set(String(d.product_id), d));

      const userMap = new Map<string, any>();
      (usersRes.data || []).forEach((u: any) => userMap.set(String(u.id), u));

      const products = (prodRes.data || []).map((p: any) => {
        const d = discMap.get(String(p.id));
        return {
          ...p,
          discount_percentage: d?.discount_percentage ?? null,
          discounted_price: d?.discounted_price ?? null,
          start_date: d?.start_date ?? null,
          expiry_date: d?.expiry_date ?? null,
        };
      });

      const prodMap = new Map<string, any>();
      products.forEach((p: any) => prodMap.set(String(p.id), p));

      const stats = {
        total: products.length,
        available: products.filter((p: any) => Number(p.available_qty) > 0 && p.status === 'approved').length,
        outOfStock: products.filter((p: any) => Number(p.available_qty) === 0).length,
        discounted: products.filter((p: any) => Number(p.discount_percentage || 0) > 0).length,
        pending: products.filter((p: any) => p.status === 'pending').length,
      };

      const enquiries = (enqRes.data || []).map((e: any) => {
        const prod = prodMap.get(String(e.product_id));
        const cust = userMap.get(String(e.customer_id));
        return {
          ...e,
          product_name: prod?.name || 'Product',
          unit: prod?.unit || 'kg',
          customer_name: cust?.full_name || 'Customer',
          customer_mobile: cust?.mobile_number || '',
        };
      });

      const reviews = (revRes.data || []).map((r: any) => ({
        ...r,
        customer_name: userMap.get(String(r.customer_id))?.full_name || 'Customer',
      }));

      const reports = (repRes.data || [])
        .filter((rep: any) => prodMap.has(String(rep.product_id)))
        .map((rep: any) => ({
          ...rep,
          product_name: prodMap.get(String(rep.product_id))?.name || 'Product',
          customer_name: userMap.get(String(rep.customer_id))?.full_name || 'Customer',
        }));

      res.json({ stats, products, delivery: delRes.data || null, enquiries, reviews, reports });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Add product
  router.post('/products', async (req, res) => {
    try {
      const { farmer_id, name, category, description, image_url, original_price, available_qty, unit, harvest_date, village, district, state, pincode, delivery_available } = req.body;
      const actorResult = await resolveActor(req, farmer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'farmer') return res.status(403).json({ error: 'Only farmers can add products.' });

      if (!name || !String(name).trim() || !category) {
        return res.status(400).json({ error: 'Product name and category are required.' });
      }
      const priceNum = Number(original_price);
      const qtyNum = Number(available_qty);
      if (!Number.isFinite(priceNum) || priceNum <= 0 || !Number.isFinite(qtyNum) || qtyNum < 0) {
        return res.status(400).json({ error: 'Price must be positive and quantity cannot be negative.' });
      }

      const { data: recentProds } = await supabaseAdmin
        .from('products')
        .select('id, name, category, created_at')
        .eq('farmer_id', actor.id)
        .eq('category', category)
        .order('id', { ascending: false })
        .limit(3);

      const now = Date.now();
      const dup = (recentProds || []).find(
        (p: any) =>
          String(p.name).trim().toLowerCase() === String(name).trim().toLowerCase() &&
          now - new Date(p.created_at).getTime() < 5000
      );
      if (dup) {
        return res.status(409).json({ error: 'This product was just added. Duplicate submission prevented.' });
      }

      const { data: inserted, error } = await supabaseAdmin
        .from('products')
        .insert({
          farmer_id: actor.id,
          name: String(name).trim(),
          category,
          description: description || '',
          image_url: image_url || '',
          original_price: priceNum,
          available_qty: qtyNum,
          unit: unit || 'kg',
          harvest_date: harvest_date || '',
          village: village || actor.village_town || '',
          district: district || actor.district || '',
          state: state || actor.state || '',
          pincode: pincode || actor.pincode || '',
          delivery_available: delivery_available !== undefined ? (delivery_available ? 1 : 0) : 1,
          status: 'approved',
          ai_verification_status: 'Direct Listing',
          ai_verification_details: 'Live camera upload.',
        })
        .select('id')
        .single();

      if (error) throw error;
      res.json({ success: true, productId: inserted.id, message: 'Product added successfully and published to marketplace.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update product
  router.put('/products/:id', async (req, res) => {
    try {
      const productId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { farmer_id, name, category, description, image_url, original_price, available_qty, unit, harvest_date, village, district, state, pincode, delivery_available } = req.body;
      const actorResult = await resolveActor(req, farmer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'farmer') return res.status(403).json({ error: 'Only farmers can update products.' });

      const { data: existing } = await supabaseAdmin.from('products').select('id, farmer_id').eq('id', productId).maybeSingle();
      if (!existing) return res.status(404).json({ error: 'Product not found.' });
      if (String(existing.farmer_id) !== String(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only edit your own products.' });
      }

      const { error } = await supabaseAdmin
        .from('products')
        .update({
          name,
          category,
          description,
          image_url,
          original_price: Number(original_price),
          available_qty: Number(available_qty),
          unit,
          harvest_date,
          village,
          district,
          state,
          pincode,
          delivery_available: delivery_available ? 1 : 0,
        })
        .eq('id', productId)
        .eq('farmer_id', actor.id);

      if (error) throw error;
      res.json({ success: true, message: 'Product updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete product (owner farmer only)
  router.delete('/products/:id', async (req, res) => {
    try {
      const productId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const providedFarmerId = req.body?.farmer_id ?? req.query?.farmer_id ?? req.headers['x-user-id'];
      const actorResult = await resolveActor(req, providedFarmerId);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Permission denied. Only farmers can delete products.' });
      }

      const { data: product } = await supabaseAdmin.from('products').select('id, farmer_id, name').eq('id', productId).maybeSingle();
      if (!product) return res.status(404).json({ error: 'Product not found or already deleted.' });
      if (String(product.farmer_id) !== String(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You cannot delete products belonging to another farmer.' });
      }

      await Promise.all([
        supabaseAdmin.from('discounts').delete().eq('product_id', productId),
        supabaseAdmin.from('reports').delete().eq('product_id', productId),
        supabaseAdmin.from('enquiries').delete().eq('product_id', productId),
      ]);

      const { error } = await supabaseAdmin.from('products').delete().eq('id', productId).eq('farmer_id', actor.id);
      if (error) throw error;

      res.json({ success: true, deletedId: productId, message: `"${product.name}" deleted permanently.` });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to delete product.' });
    }
  });

  // Add or update discount
  router.post('/products/:id/discount', async (req, res) => {
    try {
      const productId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { farmer_id, discount_percentage, discounted_price, start_date, expiry_date } = req.body;
      const actorResult = await resolveActor(req, farmer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });

      const { data: product } = await supabaseAdmin.from('products').select('id, farmer_id').eq('id', productId).maybeSingle();
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      if (String(product.farmer_id) !== String(actorResult.user.id)) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      const { data: existing } = await supabaseAdmin.from('discounts').select('id').eq('product_id', productId).maybeSingle();
      if (existing) {
        const { error } = await supabaseAdmin
          .from('discounts')
          .update({
            discount_percentage: Number(discount_percentage),
            discounted_price: Number(discounted_price),
            start_date,
            expiry_date,
          })
          .eq('product_id', productId);
        if (error) throw error;
      } else {
        const { error } = await supabaseAdmin.from('discounts').insert({
          product_id: productId,
          discount_percentage: Number(discount_percentage),
          discounted_price: Number(discounted_price),
          start_date,
          expiry_date,
        });
        if (error) throw error;
      }

      res.json({ success: true, message: 'Discount applied successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Remove discount
  router.delete('/products/:id/discount', async (req, res) => {
    try {
      const productId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const providedFarmerId = req.body?.farmer_id ?? req.query?.farmer_id ?? req.headers['x-user-id'];
      const actorResult = await resolveActor(req, providedFarmerId);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });

      const { data: product } = await supabaseAdmin.from('products').select('id, farmer_id').eq('id', productId).maybeSingle();
      if (!product) return res.status(404).json({ error: 'Product not found.' });
      if (String(product.farmer_id) !== String(actorResult.user.id)) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      await supabaseAdmin.from('discounts').delete().eq('product_id', productId);
      res.json({ success: true, message: 'Discount removed successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update delivery settings
  router.put('/farmer/:id/delivery', async (req, res) => {
    try {
      const farmerId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const actorResult = await resolveActor(req, farmerId);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      if (actorResult.user.role !== 'farmer' || String(actorResult.user.id) !== String(farmerId)) {
        return res.status(403).json({ error: 'Permission denied.' });
      }

      const { home_delivery, farm_pickup, charge_per_km, max_delivery_distance, estimated_delivery_days, min_order_qty, instructions } = req.body;
      const payload = {
        home_delivery: home_delivery ? 1 : 0,
        farm_pickup: farm_pickup ? 1 : 0,
        charge_per_km: Number(charge_per_km),
        max_delivery_distance: Number(max_delivery_distance),
        estimated_delivery_days: Number(estimated_delivery_days),
        min_order_qty: Number(min_order_qty || 1),
        instructions: instructions || '',
      };

      const { data: existing } = await supabaseAdmin.from('delivery_settings').select('id').eq('farmer_id', farmerId).maybeSingle();
      if (existing) {
        const { error } = await supabaseAdmin.from('delivery_settings').update(payload).eq('farmer_id', farmerId);
        if (error) throw error;
      } else {
        const { error } = await supabaseAdmin.from('delivery_settings').insert({ farmer_id: farmerId, ...payload });
        if (error) throw error;
      }

      res.json({ success: true, message: 'Delivery settings updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Place order / enquiry
  router.post('/enquiries', async (req, res) => {
    try {
      const { product_id, customer_id, farmer_id, quantity, delivery_type, delivery_address, estimated_product_cost, estimated_delivery_charge, total_cost, message } = req.body;
      const actorResult = await resolveActor(req, customer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'customer') return res.status(403).json({ error: 'Only customers can place orders.' });

      const qty = Number(quantity);
      if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'Quantity must be greater than zero.' });
      if (!['home', 'pickup'].includes(delivery_type)) return res.status(400).json({ error: 'Invalid delivery option.' });

      const prodId = /^\d+$/.test(String(product_id)) ? Number(product_id) : product_id;
      const { data: product } = await supabaseAdmin.from('products').select('id, farmer_id, available_qty, name, status').eq('id', prodId).maybeSingle();
      if (!product) return res.status(404).json({ error: 'Product not found' });
      if (product.status !== 'approved') return res.status(400).json({ error: 'Product is not available for ordering' });
      if (Number(product.available_qty) < qty) {
        return res.status(400).json({ error: `Insufficient stock! Only ${product.available_qty} available for ${product.name}.` });
      }

      // Duplicate order guard within 3 seconds
      const { data: recentOrders } = await supabaseAdmin
        .from('enquiries')
        .select('id, quantity, delivery_type, status, created_at')
        .eq('customer_id', actor.id)
        .eq('product_id', product.id)
        .eq('status', 'Pending')
        .order('id', { ascending: false })
        .limit(2);

      const now = Date.now();
      const dup = (recentOrders || []).find(
        (o: any) =>
          Number(o.quantity) === qty &&
          o.delivery_type === delivery_type &&
          now - new Date(o.created_at).getTime() < 3000
      );
      if (dup) {
        return res.status(409).json({ error: 'Order already submitted. Please check your orders.' });
      }

      const newQty = Number((Number(product.available_qty) - qty).toFixed(4));
      const { error: stockErr } = await supabaseAdmin
        .from('products')
        .update({ available_qty: newQty })
        .eq('id', product.id);
      if (stockErr) throw stockErr;

      const { data: insertedOrder, error: orderErr } = await supabaseAdmin
        .from('enquiries')
        .insert({
          product_id: product.id,
          customer_id: actor.id,
          farmer_id: farmer_id || product.farmer_id,
          quantity: qty,
          delivery_type,
          delivery_address: delivery_address || '',
          estimated_product_cost: Number(estimated_product_cost),
          estimated_delivery_charge: Number(estimated_delivery_charge || 0),
          total_cost: Number(total_cost),
          message: message || '',
          status: 'Pending',
        })
        .select('id')
        .single();

      if (orderErr) {
        // Restore stock on failure
        await supabaseAdmin.from('products').update({ available_qty: product.available_qty }).eq('id', product.id);
        throw orderErr;
      }

      res.json({ success: true, enquiryId: insertedOrder.id, message: 'Order placed successfully! Stock updated.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get customer enquiries
  router.get('/enquiries/customer/:id', async (req, res) => {
    try {
      const customerId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const [enqRes, prodRes, userRes] = await Promise.all([
        supabaseAdmin.from('enquiries').select('*').eq('customer_id', customerId).order('id', { ascending: false }),
        supabaseAdmin.from('products').select('id, name, unit, image_url'),
        supabaseAdmin.from('users').select('id, full_name, mobile_number, village_town, district'),
      ]);

      if (enqRes.error) throw enqRes.error;
      const prodMap = new Map<string, any>();
      (prodRes.data || []).forEach((p: any) => prodMap.set(String(p.id), p));
      const userMap = new Map<string, any>();
      (userRes.data || []).forEach((u: any) => userMap.set(String(u.id), u));

      const result = (enqRes.data || []).map((e: any) => {
        const prod = prodMap.get(String(e.product_id));
        const farmer = userMap.get(String(e.farmer_id));
        return {
          ...e,
          product_name: prod?.name || 'Product',
          unit: prod?.unit || 'kg',
          image_url: prod?.image_url || '',
          farmer_name: farmer?.full_name || 'Farmer',
          farmer_mobile: farmer?.mobile_number || '',
          farmer_village: farmer?.village_town || '',
          farmer_district: farmer?.district || '',
        };
      });

      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Cancel order (Customer only, cannot cancel Delivered)
  router.put('/enquiries/:id/cancel', async (req, res) => {
    try {
      const enquiryId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const providedCustomerId = req.body?.customer_id ?? req.query?.customer_id ?? req.headers['x-user-id'];
      const actorResult = await resolveActor(req, providedCustomerId);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'customer') {
        return res.status(403).json({ error: 'Permission denied. Only customers can cancel their orders.' });
      }

      const { data: enquiry } = await supabaseAdmin.from('enquiries').select('*').eq('id', enquiryId).maybeSingle();
      if (!enquiry) return res.status(404).json({ error: 'Order not found.' });
      if (String(enquiry.customer_id) !== String(actor.id)) {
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

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('enquiries')
        .update({ status: 'Cancelled' })
        .eq('id', enquiryId)
        .eq('customer_id', actor.id)
        .select('*')
        .single();

      if (updErr) throw updErr;

      // Restore product stock
      const { data: prod } = await supabaseAdmin.from('products').select('available_qty').eq('id', enquiry.product_id).maybeSingle();
      if (prod) {
        await supabaseAdmin
          .from('products')
          .update({ available_qty: Number((Number(prod.available_qty) + Number(enquiry.quantity)).toFixed(4)) })
          .eq('id', enquiry.product_id);
      }

      res.json({ success: true, message: 'Order cancelled successfully.', order: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to cancel order.' });
    }
  });

  // Update order status (Farmer only; cannot process Cancelled orders)
  router.put('/enquiries/:id/status', async (req, res) => {
    try {
      const enquiryId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { farmer_id, status, final_price, final_delivery_charge, estimated_days } = req.body;
      const actorResult = await resolveActor(req, farmer_id ?? req.headers['x-user-id']);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'farmer') {
        return res.status(403).json({ error: 'Permission denied. Only farmers can update order status.' });
      }

      const { data: enquiry } = await supabaseAdmin.from('enquiries').select('*').eq('id', enquiryId).maybeSingle();
      if (!enquiry) return res.status(404).json({ error: 'Order not found.' });
      if (String(enquiry.farmer_id) !== String(actor.id)) {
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

      const { error } = await supabaseAdmin
        .from('enquiries')
        .update({
          status,
          final_price: final_price !== undefined && final_price !== null ? Number(final_price) : null,
          final_delivery_charge: final_delivery_charge !== undefined && final_delivery_charge !== null ? Number(final_delivery_charge) : null,
          estimated_days: estimated_days !== undefined && estimated_days !== null ? Number(estimated_days) : null,
        })
        .eq('id', enquiryId)
        .eq('farmer_id', actor.id);

      if (error) throw error;

      if (status === 'Rejected') {
        const { data: prod } = await supabaseAdmin.from('products').select('available_qty').eq('id', enquiry.product_id).maybeSingle();
        if (prod) {
          await supabaseAdmin
            .from('products')
            .update({ available_qty: Number((Number(prod.available_qty) + Number(enquiry.quantity)).toFixed(4)) })
            .eq('id', enquiry.product_id);
        }
      }

      res.json({ success: true, message: 'Order status updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete enquiry from order history
  router.delete('/enquiries/:id', async (req, res) => {
    try {
      const enquiryId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const providedCustomerId = req.body?.customer_id ?? req.query?.customer_id ?? req.headers['x-user-id'];
      const actorResult = await resolveActor(req, providedCustomerId);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      const actor = actorResult.user;
      if (actor.role !== 'customer') {
        return res.status(403).json({ error: 'Only customers can remove orders from their history.' });
      }

      const { data: enquiry } = await supabaseAdmin.from('enquiries').select('id, customer_id, status').eq('id', enquiryId).maybeSingle();
      if (!enquiry) return res.status(404).json({ error: 'Order not found.' });
      if (String(enquiry.customer_id) !== String(actor.id)) {
        return res.status(403).json({ error: 'Permission denied. You can only remove your own orders.' });
      }
      if (!['Delivered', 'Cancelled', 'Rejected'].includes(enquiry.status)) {
        return res.status(400).json({ error: 'Active orders must be cancelled or delivered before removing from history.' });
      }

      const { error } = await supabaseAdmin.from('enquiries').delete().eq('id', enquiryId).eq('customer_id', actor.id);
      if (error) throw error;

      res.json({ success: true, message: 'Order removed permanently' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reviews
  router.post('/reviews', async (req, res) => {
    try {
      const { farmer_id, customer_id, product_id, rating, comment, is_verified_purchase } = req.body;
      const actorResult = await resolveActor(req, customer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      if (!farmer_id || !rating) {
        return res.status(400).json({ error: 'Missing review details' });
      }

      const { data: existingList } = await supabaseAdmin
        .from('reviews')
        .select('id, product_id')
        .eq('customer_id', actorResult.user.id)
        .eq('farmer_id', farmer_id);

      const dup = (existingList || []).find((r: any) => !product_id || r.product_id === product_id);
      if (dup) {
        return res.status(400).json({ error: 'You have already reviewed this farmer/product.' });
      }

      const { error } = await supabaseAdmin.from('reviews').insert({
        farmer_id,
        customer_id: actorResult.user.id,
        product_id: product_id || null,
        rating: Number(rating),
        comment: comment || '',
        is_verified_purchase: is_verified_purchase ? 1 : 0,
      });
      if (error) throw error;

      res.json({ success: true, message: 'Review submitted successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Reports
  router.post('/reports', async (req, res) => {
    try {
      const { product_id, customer_id, reason, details } = req.body;
      const actorResult = await resolveActor(req, customer_id);
      if (actorResult.error) return res.status(actorResult.error.status).json({ error: actorResult.error.message });
      if (!product_id || !reason) {
        return res.status(400).json({ error: 'Missing report details' });
      }
      const { error } = await supabaseAdmin.from('reports').insert({
        product_id,
        customer_id: actorResult.user.id,
        reason,
        details: details || '',
      });
      if (error) throw error;
      res.json({ success: true, message: 'Report submitted. Administrator will investigate.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Admin dashboard
  router.get('/admin/dashboard', async (req, res) => {
    try {
      const auth = await requireAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const [usersRes, prodRes, repRes, revRes, enqRes] = await Promise.all([
        supabaseAdmin
          .from('users')
          .select('id, email, role, full_name, mobile_number, village_town, district, state, status, created_at')
          .order('id', { ascending: false }),
        supabaseAdmin.from('products').select('*').order('id', { ascending: false }),
        supabaseAdmin.from('reports').select('*').order('id', { ascending: false }),
        supabaseAdmin.from('reviews').select('*').order('id', { ascending: false }),
        supabaseAdmin.from('enquiries').select('id', { count: 'exact', head: true }),
      ]);

      const allUsers = usersRes.data || [];
      const allProds = prodRes.data || [];
      const allReports = repRes.data || [];
      const allReviews = revRes.data || [];

      const userMap = new Map<string, any>();
      allUsers.forEach((u: any) => userMap.set(String(u.id), u));
      const prodMap = new Map<string, any>();
      allProds.forEach((p: any) => prodMap.set(String(p.id), p));

      const stats = {
        totalFarmers: allUsers.filter((u: any) => u.role === 'farmer').length,
        totalCustomers: allUsers.filter((u: any) => u.role === 'customer').length,
        totalProducts: allProds.length,
        pendingProducts: allProds.filter((p: any) => p.status === 'pending').length,
        approvedProducts: allProds.filter((p: any) => p.status === 'approved').length,
        rejectedProducts: allProds.filter((p: any) => p.status === 'rejected').length,
        reportedProducts: allReports.filter((r: any) => r.status === 'Pending').length,
        totalEnquiries: enqRes.count ?? 0,
      };

      const pendingProducts = allProds
        .filter((p: any) => p.status === 'pending')
        .map((p: any) => {
          const farmer = userMap.get(String(p.farmer_id));
          return {
            ...p,
            farmer_name: farmer?.full_name || 'Farmer',
            farmer_mobile: farmer?.mobile_number || '',
            farmer_village: farmer?.village_town || '',
          };
        });

      const users = allUsers.filter((u: any) => u.role !== 'admin');

      const reports = allReports.map((rep: any) => {
        const prod = prodMap.get(String(rep.product_id));
        const farmer = prod ? userMap.get(String(prod.farmer_id)) : null;
        const customer = userMap.get(String(rep.customer_id));
        return {
          ...rep,
          product_name: prod?.name || 'Product',
          image_url: prod?.image_url || '',
          farmer_name: farmer?.full_name || 'Farmer',
          customer_name: customer?.full_name || 'Customer',
        };
      });

      const reviews = allReviews.map((r: any) => ({
        ...r,
        farmer_name: userMap.get(String(r.farmer_id))?.full_name || 'Farmer',
        customer_name: userMap.get(String(r.customer_id))?.full_name || 'Customer',
      }));

      res.json({ stats, pendingProducts, users, reports, reviews });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.put('/admin/products/:id/status', async (req, res) => {
    try {
      const auth = await requireAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { status } = req.body;
      const { error } = await supabaseAdmin.from('products').update({ status }).eq('id', id);
      if (error) throw error;
      res.json({ success: true, message: `Product ${status} successfully` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.put('/admin/users/:id/status', async (req, res) => {
    try {
      const auth = await requireAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { status } = req.body;
      const { error } = await supabaseAdmin.from('users').update({ status }).eq('id', id);
      if (error) throw error;
      res.json({ success: true, message: `User status updated to ${status}` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.put('/admin/reports/:id', async (req, res) => {
    try {
      const auth = await requireAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { status } = req.body;
      const { error } = await supabaseAdmin.from('reports').update({ status }).eq('id', id);
      if (error) throw error;
      res.json({ success: true, message: 'Report updated successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/admin/reviews/:id', async (req, res) => {
    try {
      const auth = await requireAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : req.params.id;
      const { error } = await supabaseAdmin.from('reviews').delete().eq('id', id);
      if (error) throw error;
      res.json({ success: true, message: 'Review deleted by admin' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
