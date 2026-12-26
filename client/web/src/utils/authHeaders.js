/**
 * Builds consistent authenticated request headers (JWT Bearer token + requester ID).
 */
export const getAuthHeaders = (user, extraHeaders = {}) => {
  let token = user?.token || '';
  if (!token) {
    try {
      token = localStorage.getItem('token') || JSON.parse(localStorage.getItem('user') || '{}')?.token || '';
    } catch {
      token = '';
    }
  }
  const userId = user?._id || user?.id || '';
  const headers = { ...extraHeaders };
  if (userId) {
    headers['x-requester-id'] = String(userId);
    headers['x-user-id'] = String(userId);
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};
