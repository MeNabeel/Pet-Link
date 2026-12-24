import API_URL from '@/config';

/**
 * Reads a File/Blob as a Base64 Data URI (fallback only when Cloudinary is not configured).
 */
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Injects automatic WebP/AVIF format & quality transforms for Cloudinary image delivery URLs.
 */
function optimizeDeliveryUrl(secureUrl, resourceType, format) {
  if (!secureUrl || typeof secureUrl !== 'string') return secureUrl;
  if (resourceType !== 'image' || format === 'pdf') return secureUrl;
  if (secureUrl.includes('/image/upload/') && !secureUrl.includes('/image/upload/f_auto')) {
    return secureUrl.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }
  return secureUrl;
}

/**
 * Uploads a single File or Blob directly to Cloudinary using a backend-signed signature.
 * Falls back to Base64 Data URI only if Cloudinary env vars are not yet configured.
 */
export async function uploadFileToCloudinary(file, folder = 'petlink/uploads') {
  if (!file) return '';

  try {
    const sigRes = await fetch(
      `${API_URL}/api/upload/signature?folder=${encodeURIComponent(folder)}`
    );

    if (sigRes.ok) {
      const sigData = await sigRes.json();

      if (sigData && sigData.configured && sigData.uploadUrl && sigData.signature) {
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
        if (!uploadRes.ok || uploadJson.error) {
          throw new Error(uploadJson?.error?.message || 'Direct Cloudinary upload failed.');
        }

        return optimizeDeliveryUrl(
          uploadJson.secure_url,
          uploadJson.resource_type,
          uploadJson.format
        );
      }
    }
  } catch (err) {
    console.warn('[uploadMedia] Direct Cloudinary upload failed, falling back:', err.message);
  }

  return readFileAsDataUrl(file);
}

/**
 * Uploads multiple Files in parallel to Cloudinary.
 */
export async function uploadFilesToCloudinary(files, folder = 'petlink/uploads') {
  const fileList = Array.from(files || []);
  if (fileList.length === 0) return [];
  return Promise.all(fileList.map((file) => uploadFileToCloudinary(file, folder)));
}
