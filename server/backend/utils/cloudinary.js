const crypto = require('crypto');
const { URL, URLSearchParams } = require('url');
const fetch = require('node-fetch');

/**
 * Checks whether Cloudinary credentials are configured in environment variables.
 * Supports either single-line CLOUDINARY_URL (cloudinary://api_key:api_secret@cloud_name)
 * or individual CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET vars.
 */
function getCloudinaryConfig() {
  let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  const cloudinaryUrl = (process.env.CLOUDINARY_URL || '').trim();
  if ((!cloudName || !apiKey || !apiSecret) && cloudinaryUrl) {
    try {
      const parsed = new URL(cloudinaryUrl);
      if (parsed.protocol === 'cloudinary:') {
        if (!cloudName && parsed.hostname) cloudName = decodeURIComponent(parsed.hostname);
        if (!apiKey && parsed.username) apiKey = decodeURIComponent(parsed.username);
        if (!apiSecret && parsed.password) apiSecret = decodeURIComponent(parsed.password);
      }
    } catch (err) {
      console.warn('[Cloudinary] Invalid CLOUDINARY_URL format:', err.message);
    }
  }

  const isPlaceholderSecret = /^\*+$/.test(apiSecret);

  return {
    cloudName,
    apiKey,
    apiSecret: isPlaceholderSecret ? '' : apiSecret,
    configured: Boolean(cloudName && apiKey && apiSecret && !isPlaceholderSecret)
  };
}

function isCloudinaryConfigured() {
  return getCloudinaryConfig().configured;
}

/**
 * Checks if a value is a Base64 Data URI (e.g., data:image/png;base64,... or data:application/pdf;base64,...)
 */
function isBase64DataUri(value) {
  return typeof value === 'string' && /^data:[a-zA-Z0-9/+.-]+;base64,/.test(value.trim());
}

/**
 * Generates a Cloudinary SHA-1 upload signature for signed uploads.
 * Never exposes api_secret to the client.
 */
function generateUploadSignature(folder = 'petlink/uploads') {
  const { cloudName, apiKey, apiSecret, configured } = getCloudinaryConfig();
  if (!configured) {
    return { configured: false };
  }

  const cleanFolder = String(folder || 'petlink/uploads')
    .replace(/[^a-zA-Z0-9/_-]/g, '')
    .replace(/\/+/g, '/')
    .replace(/^\/|\/$/g, '') || 'petlink/uploads';

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
    folder: cleanFolder,
    timestamp
  };

  const toSign = Object.keys(paramsToSign)
    .sort()
    .map((key) => `${key}=${paramsToSign[key]}`)
    .join('&');

  const signature = crypto
    .createHash('sha1')
    .update(`${toSign}${apiSecret}`)
    .digest('hex');

  return {
    configured: true,
    cloudName,
    apiKey,
    folder: cleanFolder,
    timestamp,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`
  };
}

/**
 * Injects automatic WebP/AVIF format and quality optimization into Cloudinary image delivery URLs.
 * Skips PDFs and non-image resources so document downloads stay intact.
 */
function optimizeCloudinaryUrl(secureUrl, resourceType, format) {
  if (!secureUrl || typeof secureUrl !== 'string') return secureUrl;
  if (resourceType !== 'image' || format === 'pdf') return secureUrl;
  if (secureUrl.includes('/image/upload/') && !secureUrl.includes('/image/upload/f_auto')) {
    return secureUrl.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }
  return secureUrl;
}

/**
 * Uploads a Base64 Data URI or remote URL directly to Cloudinary via Signed REST API.
 */
async function uploadToCloudinary(fileData, folder = 'petlink/uploads') {
  if (!fileData || typeof fileData !== 'string') {
    throw new Error('No valid file payload provided for Cloudinary upload.');
  }

  const sigData = generateUploadSignature(folder);
  if (!sigData.configured) {
    throw new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend .env.');
  }

  const params = new URLSearchParams();
  params.append('file', fileData);
  params.append('api_key', sigData.apiKey);
  params.append('timestamp', String(sigData.timestamp));
  params.append('folder', sigData.folder);
  params.append('signature', sigData.signature);

  const response = await fetch(sigData.uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });

  const result = await response.json();
  if (!response.ok || result.error) {
    throw new Error(result?.error?.message || `Cloudinary upload failed with status ${response.status}`);
  }

  const optimizedUrl = optimizeCloudinaryUrl(result.secure_url, result.resource_type, result.format);

  return {
    url: optimizedUrl,
    rawUrl: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
    format: result.format,
    bytes: result.bytes
  };
}

/**
 * Safety-net helper for controllers:
 * If a field contains a Base64 Data URI and Cloudinary is configured, uploads it to Cloudinary
 * and returns the optimized HTTPS URL. Otherwise returns the original value untouched.
 */
async function ensureCloudinaryUrl(value, folder = 'petlink/uploads') {
  if (!isBase64DataUri(value)) {
    return value;
  }
  if (!isCloudinaryConfigured()) {
    return value;
  }
  try {
    const uploaded = await uploadToCloudinary(value, folder);
    return uploaded.url;
  } catch (err) {
    console.error(`[Cloudinary] Auto-upload failed for folder "${folder}":`, err.message);
    return value;
  }
}

/**
 * Safety-net helper for arrays of image strings (e.g. product.images, medicalRecord.attachments).
 */
async function ensureCloudinaryUrlArray(values, folder = 'petlink/uploads') {
  if (!Array.isArray(values) || values.length === 0) {
    return values;
  }
  if (!isCloudinaryConfigured()) {
    return values;
  }
  return Promise.all(values.map((item) => ensureCloudinaryUrl(item, folder)));
}

/**
 * Safety-net helper for Pet documents array: [{ name, fileType, data }]
 */
async function ensureCloudinaryDocuments(documents, folder = 'petlink/documents') {
  if (!Array.isArray(documents) || documents.length === 0) {
    return documents;
  }
  if (!isCloudinaryConfigured()) {
    return documents;
  }
  return Promise.all(
    documents.map(async (doc) => {
      if (doc && typeof doc === 'object' && isBase64DataUri(doc.data)) {
        const url = await ensureCloudinaryUrl(doc.data, folder);
        return { ...doc, data: url };
      }
      return doc;
    })
  );
}

module.exports = {
  getCloudinaryConfig,
  isCloudinaryConfigured,
  isBase64DataUri,
  generateUploadSignature,
  optimizeCloudinaryUrl,
  uploadToCloudinary,
  ensureCloudinaryUrl,
  ensureCloudinaryUrlArray,
  ensureCloudinaryDocuments
};
