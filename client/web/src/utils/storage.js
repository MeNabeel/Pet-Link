/**
 * Sanitizes user object to strip heavy base64 image strings and collection arrays
 * before writing to browser localStorage to prevent QuotaExceededError.
 */
export const sanitizeUserForStorage = (userObj) => {
  if (!userObj) return null;

  // Extract nested arrays and heavy fields
  const cleanUser = { ...userObj };
  delete cleanUser.pets;
  delete cleanUser.appointments;
  delete cleanUser.notifications;
  delete cleanUser.wishlists;

  // Truncate profilePic/coverPhoto if they are giant base64 data URLs (>1000 chars)
  let cleanPic = cleanUser.profilePic;
  if (cleanPic && typeof cleanPic === 'string' && cleanPic.startsWith('data:') && cleanPic.length > 1000) {
    cleanPic = undefined;
  }

  let cleanCover = cleanUser.coverPhoto;
  if (cleanCover && typeof cleanCover === 'string' && cleanCover.startsWith('data:') && cleanCover.length > 1000) {
    cleanCover = undefined;
  }

  return {
    ...cleanUser,
    profilePic: cleanPic,
    coverPhoto: cleanCover
  };
};

/**
 * Safely writes user object to localStorage with try-catch fallback,
 * preserving JWT token across profile refreshes.
 */
export const safeSetUserStorage = (userObj) => {
  if (!userObj) return;
  try {
    const minimalUser = sanitizeUserForStorage(userObj);
    let existingToken = '';
    try {
      const prevRaw = localStorage.getItem('user');
      if (prevRaw) {
        existingToken = JSON.parse(prevRaw)?.token || '';
      }
    } catch {
      existingToken = '';
    }
    const finalToken = minimalUser.token || existingToken || localStorage.getItem('token') || '';
    if (finalToken) {
      minimalUser.token = finalToken;
      localStorage.setItem('token', finalToken);
    }
    localStorage.setItem('user', JSON.stringify(minimalUser));
  } catch (err) {
    console.warn('Storage quota warning when persisting user session:', err.message);
  }
};
