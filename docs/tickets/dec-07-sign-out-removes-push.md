# Decision 7: signing out removes this device's push subscription

**Status:** in review
**Branch:** `decisions/sign-out-removes-push`
**Decided by:** Emi, 13 Dec 2026 ("7- remove")

## Change

Sign-out was added in PR #36 (QA-02). Ticket 024 left the push subscription in place on sign-out ("Signing out does not remove the subscription"). Now:

- `components/auth/sign-out-button.tsx` is a client component. On submit it first removes this browser's push subscription, then calls `signOutAction()`. Without JavaScript the form still posts straight to `signOutAction()`.
- `lib/push/sign-out.ts`: finds this browser's subscription through the existing `/sw.js` registration (never registers one), deletes the signed-in member's row for that endpoint with the existing `deletePushSubscriptionAction()` (RLS: own rows only), then unsubscribes in the browser. Best effort, with a 3 second timeout per step, so nothing can stop the sign-out.
- Other devices of the same member keep their subscriptions.

## Tests

- Unit `lib/push/sign-out.test.ts` (5 cases): order (server delete, then browser unsubscribe), no subscription, server delete fails, lookup throws, timeout.
- Component `components/auth/sign-out-button.test.tsx` (2 cases): push removed before sign-out; a double tap signs out once.
- e2e `e2e/sign-out-push.spec.ts` (2 cases, browser push APIs stubbed like `e2e/push.spec.ts`): after signing out, the row is gone and the browser is unsubscribed; signing out without a subscription still works.
