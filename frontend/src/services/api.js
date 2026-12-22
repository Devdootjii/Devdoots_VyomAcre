import axios from 'axios';

/* ============================================================
   Ek hi source of truth: LIVE backend.
   PostgreSQL database, seeded rooftops, admin accounts — sab LIVE
   backend pe hain, isliye local dev frontend bhi wahi use karta hai.
   (Local backend chahiye ho toh neeche wali line se switch kar lena.)
   ============================================================ */
const API_BASE_URL = 'https://devdoots-vyomacre-y0gr.onrender.com';
// const API_BASE_URL = 'http://127.0.0.1:8000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('vyomacre_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// FIX 1: loginUser / signupUser (Token exact data.data.token se)
export const signupUser = async (userData) => {
  const res = await apiClient.post('/api/auth/signup', userData);
  const result = res.data;
  const token = result?.data?.token || result?.token;
  const user = result?.data?.user || result?.user;
  if (token) localStorage.setItem('vyomacre_token', token);
  if (user) localStorage.setItem('vyomacre_user', JSON.stringify(user));
  return result;
};

export const loginUser = async (credentials) => {
  const res = await apiClient.post('/api/auth/login', credentials);
  const result = res.data;
  const token = result?.data?.token || result?.token;
  const user = result?.data?.user || result?.user;
  if (token) localStorage.setItem('vyomacre_token', token);
  if (user) localStorage.setItem('vyomacre_user', JSON.stringify(user));
  return result;
};

export const getCurrentUser = async () => {
  const res = await apiClient.get('/api/auth/me');
  return res.data;
};

// FIX 5: getOwnerRoofs (Query param hata kar Path param banaya)
export const submitRoofDetails = async (roofData) => {
  const res = await apiClient.post('/api/roofs/add', roofData);
  return res.data;
};

export const getOwnerRoofs = async (phone) => {
  const res = await apiClient.get(`/api/roofs/owner/${phone}`);
  return res.data;
};

// FIX 3: getFilteredRoofs (Direct endpoint par params)
export const getFilteredRoofs = async (filters = {}) => {
  const cleanParams = {};
  if (filters.city && filters.city !== 'ALL') cleanParams.city = filters.city;
  if (filters.roof_type && filters.roof_type !== 'ALL') cleanParams.roof_type = filters.roof_type;
  if (filters.min_area) cleanParams.min_area = filters.min_area;
  if (filters.max_area) cleanParams.max_area = filters.max_area;
  const res = await apiClient.get('/api/roofs', { params: cleanParams });
  return res.data;
};

export const getAllRoofs = async (params = {}) => {
  const res = await apiClient.get('/api/roofs', { params });
  return res.data;
};

export const getVerifiedRoofs = async () => {
  const res = await apiClient.get('/api/roofs/verified');
  return res.data;
};

// FIX 4: getScannedZones (Galat endpoint fix)
export const getScannedZones = async () => {
  const res = await apiClient.get('/api/zones/scanned');
  return res.data;
};

// FIX 2: getSeekerLeaseRequests (No Params, only /mine)
export const getSeekerLeaseRequests = async () => {
  const res = await apiClient.get('/api/lease-requests/mine');
  return res.data;
};

// Owner Inbox (No owner_id param)
export const getOwnerLeaseRequests = async () => {
  const res = await apiClient.get('/api/lease-requests');
  return res.data;
};

// Seeker Lease Dispatch
export const createLeaseRequest = async (payload) => {
  const res = await apiClient.post('/api/lease-requests', payload);
  return res.data;
};
// AI chatbot — POST /api/ai/ask (envelope: {status, data: {answer}})
export const askAI = async (question, context = 'landing') => {
  const res = await apiClient.post('/api/ai/ask', { question, context });
  return res.data;
};

// Owner accepts/rejects a lease request — PATCH /api/lease-requests/{id}
// `terms` is optional and owner-only: { monthly_rent, lease_months, start_date }.
// Sending only `status` behaves exactly as before.
export const updateLeaseRequest = async (id, status, terms = {}) => {
  const res = await apiClient.patch(`/api/lease-requests/${id}`, { status, ...terms });
  return res.data;
};

// Everything the agreement page needs — GET /api/lease-requests/{id}/agreement
// Readable by the roof's owner, the seeker who sent the request, or an admin.
export const getAgreement = async (leaseId) => {
  const res = await apiClient.get(`/api/lease-requests/${leaseId}/agreement`);
  return res.data;
};

export default apiClient;

// --- Google sign-in + password reset (Dec 2026) ---

export const getAuthCapabilities = async () => {
  const res = await apiClient.get('/api/auth/capabilities');
  return res.data;
};

export const googleLogin = async (payload) => {
  // payload is { access_token } from the OAuth token client, or { credential }
  const res = await apiClient.post('/api/auth/google', payload);
  const result = res.data;
  const token = result?.data?.token || result?.token;
  const user = result?.data?.user || result?.user;
  if (token) localStorage.setItem('vyomacre_token', token);
  if (user) localStorage.setItem('vyomacre_user', JSON.stringify(user));
  return result;
};

export const completeGoogleSignup = async (payload) => {
  const res = await apiClient.post('/api/auth/google/complete', payload);
  const result = res.data;
  const token = result?.data?.token || result?.token;
  const user = result?.data?.user || result?.user;
  if (token) localStorage.setItem('vyomacre_token', token);
  if (user) localStorage.setItem('vyomacre_user', JSON.stringify(user));
  return result;
};

export const changePassword = async (currentPassword, newPassword) => {
  const res = await apiClient.post('/api/auth/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  });
  return res.data;
};

export const forgotPassword = async (email) => {
  const res = await apiClient.post('/api/auth/forgot-password', { email });
  return res.data;
};

export const resetPassword = async (token, newPassword) => {
  const res = await apiClient.post('/api/auth/reset-password', {
    token,
    new_password: newPassword,
  });
  return res.data;
};

// --- Roof photos and videos (Dec 2026) ---

export const getMediaConfig = async () => {
  const res = await apiClient.get('/api/roofs/media-config');
  return res.data;
};

export const addRoofMedia = async (roofId, payload) => {
  const res = await apiClient.post(`/api/roofs/${roofId}/media`, payload);
  return res.data;
};

export const deleteRoofMedia = async (roofId, mediaId) => {
  const res = await apiClient.delete(`/api/roofs/${roofId}/media/${mediaId}`);
  return res.data;
};

// --- Admin: accounts and leases (Dec 2026) ---

export const getAdminUsers = async (params = {}) => {
  const res = await apiClient.get('/api/admin/users', { params });
  return res.data;
};

export const getAdminLeases = async (params = {}) => {
  const res = await apiClient.get('/api/admin/leases', { params });
  return res.data;
};

export const adminDeleteRoof = async (roofId) => {
  const res = await apiClient.delete(`/api/admin/roofs/${roofId}`);
  return res.data;
};

export const adminDeleteUser = async (userId, withRoofs = false) => {
  const res = await apiClient.delete(`/api/admin/users/${userId}`, {
    params: withRoofs ? { with_roofs: true } : {},
  });
  return res.data;
};

export const adminResetUserPassword = async (userId) => {
  const res = await apiClient.post(`/api/admin/users/${userId}/reset-password`);
  return res.data;
};

// --- Rent ledger (Dec 2026) ---
// VyomAcre never holds the money: these record what is owed, and the pay
// link opens the company's own UPI app to pay the owner directly.

export const getRentLedger = async (leaseId) => {
  const res = await apiClient.get(`/api/lease-requests/${leaseId}/rent`);
  return res.data;
};

export const createRentSchedule = async (leaseId) => {
  const res = await apiClient.post(`/api/lease-requests/${leaseId}/rent/schedule`);
  return res.data;
};

export const markRentEntry = async (leaseId, entryId, status, note) => {
  const res = await apiClient.patch(`/api/lease-requests/${leaseId}/rent/${entryId}`, {
    status,
    ...(note ? { note } : {}),
  });
  return res.data;
};

export const setUpiId = async (upiId) => {
  const res = await apiClient.post('/api/auth/upi-id', { upi_id: upiId });
  return res.data;
};
