# Ticket 016 — Code of conduct, report a person, my reports (P0a gap)

**Status:** open, P0a gap found on main 9156201  
**Branch:** `ticket/016-safety-conduct`  
**Depends on:** ticket 010 (report and block land there); ticket 014  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Finish the P0a safety basics: a code of conduct members accept, reporting a person as well as an event, and a list of the member's own reports.

## Scope

- Code of conduct page in es-AR (template text, invented by us) linked from sign-up, the invite landing and the profile. Accepting it at sign-up and on joining a community is recorded with a timestamp.
- Report a person (mockup 17) with the same categories as event reports: unsafe, harassment, misleading plan, spam, other; optional text; option to block (uses ticket 014).
- "mis reportes" shows the member's reports and their status.
- Check what ticket 010 shipped first and only add what is missing.

## Out of scope

- Reports queue for organizers (ticket 023).
- Emergency info and in-event help button (later).

## Acceptance criteria

- A new member cannot finish sign-up without accepting the code of conduct.
- A member can report another person; the report is confidential and visible to organizers only.
- The reporter sees their report in "mis reportes".

## Tests

- pgTAP: report a person is readable by the reporter and organizers only; acceptance timestamp stored. Slug `faro-test-016`.
- e2e: accept conduct at sign-up, report a person, see it in mis reportes.

## Spec references

- Section 3.16 (safety and trust), mockup 17.
