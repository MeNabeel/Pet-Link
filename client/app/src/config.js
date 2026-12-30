const PRODUCTION_API_URL = 'https://pet-link-backend.onrender.com';

// Always default to the HTTPS production API so standalone Android/iOS builds
// never accidentally point to emulator localhost (10.0.2.2). Local development
// can explicitly override this via EXPO_PUBLIC_API_URL.
const rawApiUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim() || PRODUCTION_API_URL;
const API_URL = rawApiUrl.endsWith('/') ? rawApiUrl.slice(0, -1) : rawApiUrl;

export default API_URL;
