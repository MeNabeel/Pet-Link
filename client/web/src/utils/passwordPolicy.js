/**
 * Shared Strong Password Policy for PetLink Frontend
 * Mirrors server/backend/utils/passwordPolicy.js:
 *  - Minimum 8 characters
 *  - Uppercase (A-Z)
 *  - Lowercase (a-z)
 *  - Number (0-9)
 *  - Special character (!@#$%^&*...)
 *  - No spaces
 */
export function evaluatePasswordStrength(password = '') {
  const value = String(password);

  const checks = {
    minLength: value.length >= 8,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasNumber: /\d/.test(value),
    hasSpecial: /[^A-Za-z0-9\s]/.test(value),
    noSpaces: !/\s/.test(value)
  };

  const passedCount = [
    checks.minLength,
    checks.hasUpper,
    checks.hasLower,
    checks.hasNumber,
    checks.hasSpecial
  ].filter(Boolean).length;

  let level = 0; // 0..4
  let label = '';
  let tone = 'idle';

  if (value.length > 0) {
    if (!checks.noSpaces || passedCount <= 2) {
      level = 1;
      label = 'Weak';
      tone = 'weak';
    } else if (passedCount === 3) {
      level = 2;
      label = 'Fair';
      tone = 'fair';
    } else if (passedCount === 4) {
      level = 3;
      label = 'Good';
      tone = 'good';
    } else {
      level = 4;
      label = 'Strong';
      tone = 'strong';
    }
  }

  const isStrong =
    checks.minLength &&
    checks.hasUpper &&
    checks.hasLower &&
    checks.hasNumber &&
    checks.hasSpecial &&
    checks.noSpaces;

  return { checks, level, label, tone, isStrong };
}

export function validateStrongPassword(password = '') {
  const value = String(password);
  if (value.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (/\s/.test(value)) {
    return 'Password must not contain spaces.';
  }
  if (!/[A-Z]/.test(value)) {
    return 'Password must include at least one uppercase letter (A-Z).';
  }
  if (!/[a-z]/.test(value)) {
    return 'Password must include at least one lowercase letter (a-z).';
  }
  if (!/\d/.test(value)) {
    return 'Password must include at least one number (0-9).';
  }
  if (!/[^A-Za-z0-9\s]/.test(value)) {
    return 'Password must include at least one special character (e.g. !@#$%^&*).';
  }
  return null;
}
