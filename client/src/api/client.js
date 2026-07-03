// Thin fetch wrapper. In dev, Vite proxies /api to the backend; in prod,
// set VITE_API_URL to your deployed API origin.
const BASE = import.meta.env.VITE_API_URL || '';

function getToken() {
  return localStorage.getItem('devstream_token');
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // auth
  register: (body) => request('/api/auth/register', { method: 'POST', body, auth: false }),
  login: (body) => request('/api/auth/login', { method: 'POST', body, auth: false }),
  me: () => request('/api/auth/me'),

  // workspaces
  listWorkspaces: () => request('/api/workspaces'),
  createWorkspace: (name) => request('/api/workspaces', { method: 'POST', body: { name } }),
  getWorkspace: (id) => request(`/api/workspaces/${id}`),
  addMember: (id, email, role) =>
    request(`/api/workspaces/${id}/members`, { method: 'POST', body: { email, role } }),

  // files
  listFiles: (wid) => request(`/api/workspaces/${wid}/files`),
  createFile: (wid, body) => request(`/api/workspaces/${wid}/files`, { method: 'POST', body }),
  getFile: (wid, fid) => request(`/api/workspaces/${wid}/files/${fid}`),

  // reviews
  requestReview: (wid, fid) =>
    request(`/api/workspaces/${wid}/files/${fid}/review`, { method: 'POST' }),
  getReview: (wid, rid) => request(`/api/workspaces/${wid}/reviews/${rid}`),
  listReviews: (wid, fid) => request(`/api/workspaces/${wid}/files/${fid}/reviews`),

  // executions
  requestRun: (wid, fid, body = {}) =>
    request(`/api/workspaces/${wid}/files/${fid}/run`, { method: 'POST', body }),
  getExecution: (wid, eid) => request(`/api/workspaces/${wid}/executions/${eid}`),
};

export { getToken };
