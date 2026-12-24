import { Platform } from 'react-native';
import API_URL from '../config';

function optimizeDeliveryUrl(secureUrl, resourceType, format) {
  if (!secureUrl || typeof secureUrl !== 'string') return secureUrl;
  if (resourceType !== 'image' || format === 'pdf') return secureUrl;
  if (secureUrl.includes('/image/upload/') && !secureUrl.includes('/image/upload/f_auto')) {
    return secureUrl.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }
  return secureUrl;
}

async function fetchSignature(folder) {
  const sigRes = await fetch(
    `${API_URL}/api/upload/signature?folder=${encodeURIComponent(folder)}`
  );
  if (!sigRes.ok) return null;
  const sigData = await sigRes.json();
  if (!sigData || !sigData.configured || !sigData.uploadUrl || !sigData.signature) {
    return null;
  }
  return sigData;
}

async function uriToDataUrlFallback(uri) {
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    console.log('[uploadMedia] Fallback URI read warning:', err);
    return uri;
  }
}

/**
 * Uploads an Expo ImagePicker URI directly to Cloudinary using a backend-signed signature.
 * Works on iOS, Android, and Expo Web.
 */
export async function uploadUriToCloudinary(uri, folder = 'petlink/uploads') {
  if (!uri) return '';

  try {
    const sigData = await fetchSignature(folder);
    if (sigData) {
      const formData = new FormData();

      if (Platform.OS === 'web') {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        formData.append('file', blob, `upload_${Date.now()}.jpg`);
      } else {
        const filename = uri.split('/').pop() || `upload_${Date.now()}.jpg`;
        const match = /\.(\w+)$/.exec(filename);
        const ext = match ? match[1].toLowerCase() : 'jpg';
        const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

        formData.append('file', {
          uri,
          name: filename,
          type: mimeType
        });
      }

      formData.append('api_key', sigData.apiKey);
      formData.append('timestamp', String(sigData.timestamp));
      formData.append('folder', sigData.folder);
      formData.append('signature', sigData.signature);

      const uploadRes = await fetch(sigData.uploadUrl, {
        method: 'POST',
        body: formData
      });

      const uploadJson = await uploadRes.json();
      if (uploadRes.ok && uploadJson.secure_url) {
        return optimizeDeliveryUrl(
          uploadJson.secure_url,
          uploadJson.resource_type,
          uploadJson.format
        );
      }
    }
  } catch (err) {
    console.log('[uploadMedia] Direct Cloudinary upload failed, using fallback:', err);
  }

  return uriToDataUrlFallback(uri);
}

/**
 * Uploads a browser File object (used in Expo Web admin screens) directly to Cloudinary.
 */
export async function uploadWebFileToCloudinary(file, folder = 'petlink/uploads') {
  if (!file) return '';

  try {
    const sigData = await fetchSignature(folder);
    if (sigData) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', sigData.apiKey);
      formData.append('timestamp', String(sigData.timestamp));
      formData.append('folder', sigData.folder);
      formData.append('signature', sigData.signature);

      const uploadRes = await fetch(sigData.uploadUrl, {
        method: 'POST',
        body: formData
      });
      const uploadJson = await uploadRes.json();
      if (uploadRes.ok && uploadJson.secure_url) {
        return optimizeDeliveryUrl(
          uploadJson.secure_url,
          uploadJson.resource_type,
          uploadJson.format
        );
      }
    }
  } catch (err) {
    console.log('[uploadMedia] Web file Cloudinary upload failed, using fallback:', err);
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
