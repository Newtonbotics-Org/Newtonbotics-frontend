import { API_BASE_URL } from './api';
import authService from './auth';

function requireApiUrl() {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured.');
  }
}

async function safeParseJson(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) return response.json();
  const text = await response.text();
  throw new Error(`Unexpected response (${response.status}): ${text.slice(0, 200)}`);
}

async function requestReimbursementApi(path, options, fallbackMessage) {
  requireApiUrl();
  await authService.ensureValidToken();
  const response = await authService.makeAuthenticatedRequest(`${API_BASE_URL}${path}`, options);
  const data = await safeParseJson(response);
  if (!response.ok || data?.success === false) {
    const err = new Error(data?.error?.message || data?.message || fallbackMessage);
    err.status = response.status;
    throw err;
  }
  return data?.data;
}

export const reimbursementService = {
  async listMyReimbursements() {
    const data = await requestReimbursementApi('/reimbursements/my', { method: 'GET' }, 'Failed to load reimbursements');
    return Array.isArray(data?.items) ? data.items : [];
  },

  async createReimbursement(payload) {
    const data = await requestReimbursementApi(
      '/reimbursements',
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to submit reimbursement request'
    );
    return data?.item;
  },

  async updateReimbursement(id, payload) {
    const data = await requestReimbursementApi(
      `/reimbursements/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'Failed to update reimbursement request'
    );
    return data?.item;
  },

  async withdrawReimbursement(id) {
    const data = await requestReimbursementApi(
      `/reimbursements/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'Failed to withdraw reimbursement request'
    );
    return data;
  },

  async resubmitReimbursement(id, payload) {
    const data = await requestReimbursementApi(
      `/reimbursements/${encodeURIComponent(id)}/resubmit`,
      { method: 'POST', body: JSON.stringify(payload) },
      'Failed to resubmit reimbursement request'
    );
    return data?.item;
  },
};

export default reimbursementService;
