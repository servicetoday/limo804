# Formula quotes and customer acceptance

New transfer requests recompute the price with the existing fare rules using
submitted route snapshots, including every return/multi-trip leg and planned
waiting. Browser totals are ignored. The calculated total becomes the quoted
price automatically, with a private seven-day acceptance offer created in the
same transaction. No staff price or vehicle review is required.

After entering contact details, customers send the request without a review
modal and immediately see the saved quote. Customers with an email receive the price and private acceptance link by
email (when `MAILTRAP_AUTO_SEND=true`). Customers without an email receive the private link by SMS using their saved
phone number. Booking acceptance follows the same rule. If both email and
phone are provided, only email is sent. When someone
books for another passenger, notifications go to the booker contact. The
customer chooses **Accept quote & book** once to create the booking and open
the payment page. Stripe sandbox checkout collects a test payment using the
accepted amount. See [Stripe sandbox setup](stripe-sandbox.md) for deployment,
webhook and testing details.

Private request links open the latest active or accepted offer. Acceptance
still checks expiry, superseded prices and past pickup times, and repeat
acceptance returns the same booking. Vehicle and chauffeur assignment are
handled separately after booking.

Missing or stale route snapshots remain unpriced. Hourly requests have no
formula price and retain the existing enquiry flow. Existing unpriced requests
are not automatically repriced or emailed. No customer email is sent by tests.

## Release

Apply only the reviewed additive migration before rolling out the new code:

```sh
npm run db:migrate:quote-estimate
npm run db:check-release
```

The migration adds nullable JSON `quotes.estimated_fare`; older application
versions can continue inserting requests without it. The read-only release
check blocks rollout until the column is present. Do not run all migrations to
work around a failed check. Validate local staging, then hosted staging before
production promotion.

Previously sent acknowledgement emails are not resent automatically.

Customer SMS uses the existing ClickSend credentials and sender.
`CUSTOMER_SMS_AUTO_SEND=true` enables the fallback. An email delivery failure
does not trigger SMS when an email is present. Synthetic fixtures are skipped.
The `quote_sms` log prevents duplicate sends and records provider acceptance
or uncertain delivery. Apply `npm run db:migrate:customer-sms` to each target
database before deploying. Driver assignment SMS uses its existing workflow.

After verified Stripe payment, the same email-first routing sends a combined
payment receipt and booking confirmation. Phone-only customers receive an SMS
link to the printable private receipt page. See [Stripe receipt workflow](stripe-sandbox.md#payment-receipts-and-confirmation).
