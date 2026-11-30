// Shared by the customer form and server validation. Each supplied contact
// method must be valid, and at least one must be present.
export function validateContactMethods({ email = '', mobile = '', countryCode = '' }, fields = {}) {
  const emailField = fields.email || 'email';
  const mobileField = fields.mobile || 'mobile';
  email = email.trim(); mobile = mobile.trim();
  if (!email && !mobile) return { field: mobileField, message: 'Please enter a phone number or email address.' };
  if (mobile) {
    const digits = mobile.replace(/\D/g, '');
    if (mobile.length > 30 || !/^[\d\s()+.-]+$/.test(mobile) || digits.length < 6 || digits.length > 14 || !/^\+\d{1,3}$/.test(countryCode.trim())) return { field: mobileField, message: 'Please enter a valid country code and phone number.' };
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { field: emailField, message: 'Please enter a valid email address.' };
  return null;
}
