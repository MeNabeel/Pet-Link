/**
 * Shared Strong Password Policy for PetLink Backend
 * Enforces alphanumeric + special character complexity across
 * Signup, Password Recovery Reset, and Profile Change Password.
 */
function validateStrongPassword(password) {
  const value = String(password || '');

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

module.exports = { validateStrongPassword };
