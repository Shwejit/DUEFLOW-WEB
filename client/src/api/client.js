import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("dueflow_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const responseCache = new Map();
const DEFAULT_TTL_MS = 30 * 1000;

function getCacheKey(url, config = {}) {
  const params = config.params ? JSON.stringify(config.params) : "";
  return `${url}::${params}`;
}

export async function cachedGet(url, config = {}, ttlMs = DEFAULT_TTL_MS) {
  const key = getCacheKey(url, config);
  const cached = responseCache.get(key);
  const now = Date.now();

  if (cached && now - cached.ts < ttlMs) {
    return cached.data;
  }

  const { data } = await api.get(url, config);
  responseCache.set(key, { data, ts: now });
  return data;
}

export function invalidateCache(prefixes = []) {
  if (!Array.isArray(prefixes) || prefixes.length === 0) {
    responseCache.clear();
    return;
  }

  for (const key of responseCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      responseCache.delete(key);
    }
  }
}

export default api;
