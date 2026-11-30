# Stripe sandbox booking payments

Customers accept the formula quote, then choose **Pay** on the booking payment
page. The server creates a Stripe-hosted Checkout Session using the saved
booking total in AUD cents. It ignores any price sent by the browser. No
publishable key or card details pass through this application.

This integration deliberately accepts test keys only. It cannot charge real
money. The payment page and the administrator booking list label payments as
sandbox payments.

## Configuration

Keep these server-only values in the deployment's secret environment settings
and `.env.local` for local development. Never commit their values:

- `STRIPE_SECRET_KEY`: the Stripe test secret key.
- `STRIPE_WEBHOOK_SECRET`: the signing secret for this webhook destination.
- `STRIPE_APP_URL`: the application origin for Checkout return links, for
  example `http://localhost:3001` locally or `https://limo804.com.au` when hosted.

The additive database migration must be applied to each target database before
deploying this version:

```sh
npm run db:migrate:stripe
```

The sandbox webhook destination is `https://limo804.com.au/api/stripe/webhook`.
Subscribe to `checkout.session.completed` and
`checkout.session.async_payment_succeeded`. The setup script creates this
destination with the test key and saves its signing secret in ignored
`.env.local` without printing it:

```sh
node scripts/setup-stripe-webhook.mjs
```

An existing endpoint's signing secret cannot be retrieved again by this
script; copy it from Stripe's Dashboard if needed. Hosted webhook delivery
requires this code and the matching environment values to be deployed.

For local webhook delivery, use the Stripe CLI:

```sh
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded --forward-to localhost:3001/api/stripe/webhook
```

Use the CLI listener's signing secret as the local `STRIPE_WEBHOOK_SECRET`
while the listener runs. This is different from the hosted endpoint's secret.

## Payment verification and retries

`booking_payments` stores a single payment record per booking, the session ID,
attempt, expected amount and currency, payment intent and paid timestamp.
Checkout creation locks the booking and reuses its existing open session.
Expired sessions receive a new attempt and Stripe idempotency key. Paid and
processing sessions cannot start another payment.

The webhook verifies Stripe's signature against the unparsed request body.
Both the webhook and a return-page reconciliation retrieve the session from
Stripe and check its paid state, sandbox mode, booking identity, amount and
currency before marking the record paid. A success query parameter alone
never confirms payment. Duplicate deliveries are safe. Accepted booking links
remain accessible after the original quote's acceptance expiry.

Payment status is separate from booking/driver status. Refund and dispute
management are not implemented in this sandbox integration.

## Payment receipts and confirmation

After Stripe verifies a paid Checkout Session and the payment record commits,
the application sends one combined payment receipt and booking confirmation.
Email is used whenever the customer has an email address. Otherwise the
customer receives an SMS with the private receipt link. Providing both contact
methods sends email only. Earlier booking messages use a separate delivery
record, so they do not suppress the receipt.

The signed `/quote/view/[token]/receipt` page shows the recorded amount paid,
receipt number, payment date in Sydney time, transaction reference, booking
status and full journey details. It supports printing or saving as PDF through
the browser. Unpaid bookings and invalid tokens cannot open a receipt. Accepted
booking links remain valid for receipts after quote acceptance expiry.

Duplicate Stripe callbacks and return-page visits reuse the existing email or
SMS delivery record. Notification failure never reverts payment. A failed
webhook notification returns an error so Stripe can retry; return-page checks
still show the verified payment and receipt even if messaging is unavailable.
Uncertain provider outcomes require checking the delivery provider before
resending, to avoid duplicate receipts. No message is generated for an unpaid,
failed, forged or merely redirected checkout.

All receipts and messages currently identify Stripe sandbox payments; they
are test receipts and no real money is charged. No new database migration is
needed beyond the existing booking payment, email and customer SMS tables.

## Verification

```sh
npm test
npm run build
node scripts/test-stripe-checkout.mjs http://localhost:3001
```

The integration script uses synthetic contacts, creates actual test Checkout
Sessions, verifies concurrent reuse and expired-session retry, and checks
that forged webhooks and success redirects cannot mark an unpaid session
paid. It expires its open Stripe sessions and removes only its own database
fixtures. It does not submit a card payment or send customer emails.

For a full interactive test, use card `4242 4242 4242 4242`, a future expiry,
any three-digit CVC and synthetic billing details. Check that the return page
shows **Sandbox payment successful** and the admin list shows **Paid (Stripe
sandbox)**. [Stripe testing documentation](https://docs.stripe.com/testing).
