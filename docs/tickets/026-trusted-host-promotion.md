# Ticket 026 — Automatic trusted-host promotion (P0b backlog)

**Status:** in review, P0b  
**Branch:** `ticket/026-trusted-host-promotion`  
**Depends on:** tickets 009, 022  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Promote members to trusted host automatically when they meet the spec's rules, instead of only by organizers.

## Scope

- Nightly or on-demand job: 2+ hosted plans, average rating 4.0+ from at least 6 responses, 30+ days in the community, no upheld reports.
- Communities can switch to manual promotion.
- Every promotion is logged. Demotion on an upheld safety report.

## Out of scope

- Recognition badges (P1).

## Acceptance criteria

- A member meeting all rules is promoted; one missing any rule is not.
- Manual mode promotes nobody automatically.

## Tests

- Unit: eligibility rules with fixed timestamps.
- pgTAP: logging and manual mode. Slug `faro-test-026`.

## Spec references

- Section 3.5 (moving up and down).

**Decided by Emi, 13 Dec 2026:** Faro uses manual trusted-host promotion. Other communities keep the default automatic.
