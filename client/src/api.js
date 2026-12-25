const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export async function request(path, { token, method = 'GET', body, signal } = {}) {
  const res = await fetch(base + path, {
    method, signal,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (res.status === 204) return null;
  let data;
  try { data = await res.json(); } catch { throw new Error('Could not reach the Sweety API.'); }
  if (!res.ok) {
    const error = new Error(data.message || 'Request failed. Please try again.');
    error.status = res.status;
    throw error;
  }
  return data;
}
