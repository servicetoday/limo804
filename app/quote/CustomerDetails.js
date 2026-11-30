'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Minus, Plus } from 'lucide-react';
import { validateCustomer } from './customer';

const initialDetails = { firstName: '', lastName: '', countryCode: '+61', mobile: '', email: '', someoneElse: false, bookerName: '', bookerEmail: '', bookerMobile: '', bookerCountryCode: '+61', signName: '', chauffeurNote: '', reference: '', voucher: '' };

export default function CustomerDetails({ active, onBack, onComplete, busy = false, error = '' }) {
  const [details, setDetails] = useState(initialDetails);
  const [expanded, setExpanded] = useState({});
  const headingRef = useRef(null);
  useEffect(() => { if (active) { headingRef.current?.focus(); headingRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, [active]);
  function update(name, value) { setDetails(current => ({ ...current, [name]: value })); }
  function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    for (const field of form.elements) field.setCustomValidity?.('');
    const error = validateCustomer(details);
    if (error) {
      const field = form.elements.namedItem(error.field);
      field.setCustomValidity(error.message);
      field.reportValidity();
      return;
    }
    if (!form.reportValidity()) return;
    onComplete(Object.fromEntries(Object.entries(details).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])));
  }
  const textField = (name, label, type = 'text', autoComplete = undefined, required = true) => <label className="customer-field"><span>{label}</span><input name={name} type={type} value={details[name]} onChange={e => update(name, e.target.value)} required={required} autoComplete={autoComplete} maxLength={type === 'email' ? 254 : 100} /></label>;

  const phoneInput = (phoneField, countryField, emailField, label, helpId) => <label className="customer-field mobile-field"><span>{label}</span><span className="mobile-input"><select name={countryField} aria-label={`${label} country code`} value={details[countryField]} onChange={e => update(countryField, e.target.value)}>{[['+61','AU'],['+64','NZ'],['+44','UK'],['+1','US / Canada'],['+65','Singapore'],['+91','India'],['+86','China'],['+81','Japan'],['+971','UAE']].map(([code, country]) => <option key={code} value={code}>{country} {code}</option>)}</select><input name={phoneField} type="tel" inputMode="tel" autoComplete={phoneField === 'mobile' ? 'tel-national' : 'section-booker tel-national'} value={details[phoneField]} onChange={e => update(phoneField, e.target.value)} required={!details[emailField].trim()} maxLength={30} aria-label={label} aria-describedby={helpId} /></span></label>;

  return <section className="customer-card" aria-labelledby="customer-heading">
    <div className="customer-heading"><p className="eyebrow">Your journey, your details</p><h2 id="customer-heading" ref={headingRef} tabIndex={-1}>Who’s travelling?</h2><p>{details.someoneElse ? 'Enter the passenger’s details below.' : 'Add your contact details so our team can arrange your journey.'}</p></div>
    <form noValidate onSubmit={submit} onInput={e => { for (const field of e.currentTarget.elements) field.setCustomValidity?.(''); }}>
      <label className="someone-else"><input type="checkbox" checked={details.someoneElse} onChange={e => update('someoneElse', e.target.checked)} /><span>Booking for someone else<small>Tick this if the passenger isn’t you.</small></span></label>
      <div className="customer-grid">
        {textField('firstName', 'First name', 'text', 'given-name')}
        {textField('lastName', 'Last name', 'text', 'family-name')}
        {phoneInput('mobile', 'countryCode', 'email', 'Phone', 'passenger-contact-help')}
        {textField('email', 'Email', 'email', 'email', !details.mobile.trim())}
      </div>
      <p id="passenger-contact-help" className="customer-local-note">Enter at least one: phone number or email address. We send your link by email when provided; otherwise by SMS. If both are provided, we only email.</p>
      {details.someoneElse && <fieldset className="booker-details"><legend>Your contact details</legend><p id="booker-contact-help">Who should our team contact about this booking? Enter a phone number or email address.</p><div className="customer-grid">{textField('bookerName', 'Your full name', 'text', 'section-booker name')}{phoneInput('bookerMobile', 'bookerCountryCode', 'bookerEmail', 'Your phone', 'booker-contact-help')}{textField('bookerEmail', 'Your email', 'email', 'section-booker email', !details.bookerMobile.trim())}</div></fieldset>}
      <div className="customer-extras"><h3>Anything else? <span>Optional</span></h3><label className="customer-field sign-field"><span>Name on the pick-up sign</span><input name="signName" value={details.signName} onChange={e => update('signName', e.target.value)} maxLength={100} autoComplete="off" aria-describedby="sign-help" /></label><p id="sign-help">Add the name you’d like on your chauffeur’s pick-up sign.</p>
        <div className="customer-accordions">{[{ name: 'chauffeurNote', label: 'Note for your chauffeur', multiline: true }, { name: 'reference', label: 'Reference' }, { name: 'voucher', label: 'Voucher or discount code' }].map(({ name, label, multiline }) => <div className="customer-accordion" key={name}><button type="button" aria-expanded={!!expanded[name]} aria-controls={`customer-${name}`} onClick={() => setExpanded(current => ({ ...current, [name]: !current[name] }))}><span>{label}{details[name].trim() && <small>Added</small>}</span><span className="accordion-symbol">{expanded[name] ? <Minus size={13} /> : <Plus size={13} />}</span></button><div id={`customer-${name}`} hidden={!expanded[name]} className="customer-accordion-content"><label><span className="sr-only">{label}</span>{multiline ? <textarea name={name} value={details[name]} onChange={e => update(name, e.target.value)} maxLength={1000} rows={3} placeholder="Anything your chauffeur should know?" /> : <input name={name} value={details[name]} onChange={e => update(name, e.target.value)} maxLength={100} placeholder={label} />}</label>{name === 'voucher' && <p>Any discount is subject to confirmation by our team.</p>}</div></div>)}</div>
      </div>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <div className="customer-actions"><button disabled={busy} type="button" className="back-to-trip" onClick={onBack}><ArrowLeft size={17} />Back to trip</button><button type="submit" className="gold-button" disabled={busy}>{busy ? 'Sending...' : 'Send quote request'} <ArrowRight size={17} /></button></div>
      <p className="customer-local-note">Send your details to see your quote, accept it and continue to booking and payment.</p>
    </form>
  </section>;
}
