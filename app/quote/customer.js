import { validateContactMethods } from '../../lib/customer-contact.js';

export function validateCustomer(details) {
  for (const [field, label] of [['firstName', 'first name'], ['lastName', 'last name']]) {
    if (!details[field]?.trim()) return { field, message: `Please enter your ${label}.` };
  }
  const passengerError = validateContactMethods(details);
  if (passengerError) return passengerError;
  if (details.someoneElse) {
    if (!details.bookerName?.trim()) return { field: 'bookerName', message: 'Please enter your full name.' };
    const bookerError = validateContactMethods({ email: details.bookerEmail, mobile: details.bookerMobile, countryCode: details.bookerCountryCode || '+61' }, { email: 'bookerEmail', mobile: 'bookerMobile' });
    if (bookerError) return bookerError;
  }
  return null;
}
