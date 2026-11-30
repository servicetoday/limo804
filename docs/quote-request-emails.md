# Quote request acknowledgement

New transfer requests preserve a fare estimate separately from `quoted_total`.
The backend recomputes it with the existing fare rules using the submitted route
snapshots, including each return/multi-trip leg and planned waiting. Browser
totals are ignored. Route snapshots are estimates, not provider-verified final
prices. Missing or stale route snapshots leave the request unpriced. Hourly
requests remain subject to manual pricing.

The first acknowledgement includes the estimated total, any unpriced-toll
warning, and a private **View your quote request** link. The view link is signed
against the saved request identity, uses the live Limo804 domain, and grants no
booking or payment authority. The request page uses the existing quote design
and is excluded from indexing and caching. Final price approval and the
existing **Accept Quote & Book** link remain separate.

```mermaid
flowchart TD
    A[Customer submits journey] --> B[Save request and estimate]
    B --> C[Email estimate and private request link]
    C --> D[Customer views saved request]
    B --> E[Team reviews price and availability]
    E --> F[Email final price and acceptance link]
    F --> G[Customer accepts and continues to payment]
```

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

Existing requests have no historical estimate to recover. They show pending
review until the team records a price. Previously sent acknowledgement emails
are not resent automatically. No customer email is sent by the tests.
