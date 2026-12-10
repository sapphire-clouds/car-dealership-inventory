# ADR 0008: Own data-fetching hooks instead of a query library

- Status: accepted
- Date: 2026-12-10
- Requirements: FE-7 to FE-10, FE-13

## Context

The frontend reads a handful of resources (vehicles, purchases, restocks, reports, movements) and performs six mutations. Every mutation changes stock or money that is shown on several screens, so stale views after a purchase would be a real bug. The project also wanted the data layer to be readable and testable on its own.

## Decision

- `src/api/client.js` is the only module that calls `fetch`. It builds URLs, sends `Idempotency-Key` and `If-Match` headers, and turns error bodies into an `ApiError` with `code`, `status` and per-field messages.
- `useFetch(path, params, { tags })` loads data with an `AbortController`: a request is aborted on unmount or when its parameters change, so a slow old response can never overwrite a newer one.
- `useMutation(fn, { invalidates })` runs a write and then publishes tags on a small bus (`hooks/queryBus.js`). Each resource hook subscribes to its tags and refetches, so a purchase refreshes the inventory, dashboard, history and vehicle detail views at once.
- Resource hooks (`useVehicles`, `usePurchases`, `useSummary`, ...) are thin wrappers that name the endpoint and its tags. `useFetch` and `useMutation` have their own Vitest tests; the resource hooks are tested together in `resources.test.js`.

## Consequences

- No extra dependency and about 240 lines of data-layer code, all of it under test.
- There is no cache shared between screens and no background refetching; each mounted view fetches its own data. That is fine at this data size. React Query (or SWR) is the natural upgrade if caching, retries or optimistic updates become worth the dependency.
