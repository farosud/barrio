# Barrio design spec: typography, color, buttons and the PR plan (Dec 14, 2026)

Merges three critiques: `typography.md` (T), `vos-ia.md` (V), `core-loop.md` (C). Where they disagree, this file wins. Build: main `202e857`.

## 0. Decisions already made (not up for debate)
- Keep **Inter** (variable). Geist Mono only for codes, tokens, invite links.
- Section labels: **lowercase**, 13px / 600 / +0.06em tracking, tertiary grey. Never uppercase, never Title Case.
- Text colors: secondary **#B4B4BB**, tertiary **#8F8F97**, primary white. These replace `--text-sub` (#9a9aa1) and `--text-muted` (#8b8b92).
- **One solid-white primary action per screen.** The list "voy" becomes an outlined pill; secondary actions become text links (tertiary buttons).
- **People's names and event titles keep their real casing everywhere.** UI chrome (titles that are phrases, buttons, chips, tabs, field labels, section labels, empty states) stays lowercase.
- Motion: 100-320ms, `transform` and `opacity` only, off under `prefers-reduced-motion`.

## 1. Conflicts between the critiques, and how they are resolved
| # | Conflict | Decision |
|---|---|---|
| 1 | Role names. C uses "section" for a 17px item title; T uses "section" for the group label. | **T's names win.** "section" = group label only. A 17/600 item title is **heading**. Every "section" in C's row/hero/facts text means heading (titles) or row (fact values). |
| 2 | Root screen title: T 32px, V and C 34px. | **32/36** (`text-title`). Detail screens **26/30** (`text-title-detail`). Plan titles are one style, `text-title-detail` on the plan page, `text-title` on the hero-less lists. Avisos and "para aprobar" were 34 and become title (32) as roots, title-detail (26) as subpages. |
| 3 | Hero title weight: C 600; T 650/600; today 700. | **600.** No 650 (keeps static weights predictable). 700 only for panel stat numbers (`text-stat`). |
| 4 | Section-label spacing: V 24 above / 8 below; T 32 (vos) or 28 (forms) / 8. | **32 above in grouped-card screens (vos, ajustes, panel), 28 above in forms, 8 below (12 in forms).** Left padding 16px when it sits over a grouped card. |
| 5 | Section label colour: V text-sub, no tracking; T tertiary +0.06em. | T (and the decision above). |
| 6 | Row title weight: V 16/500, T 16/500, today 16/600. | **16/500** (`text-row`). |
| 7 | Plan facts values: C wants "section weight", T 16/500. | **16/500 primary** (`text-row`), labels `text-caption` tertiary. |
| 8 | Value/subtitle sizes in V (13-15px). | Subtitle = `text-caption` (13) tertiary; value on the right = `text-secondary` (14). No 15px anywhere. |
| 9 | Chevron colour: V #6B6B72 (about 3:1). | Chevron is an icon, not text: `text-text-tertiary/70`. Not a text colour role. |
| 10 | Section label on avisos day headers, "los que organizás", form groups. | All use `SectionLabel`. |
| 11 | Hero "voy": C white pill; list "voy": C outlined. | Same. Hero stays solid white (the one primary of that area), list rows outlined. |
| 12 | Input size 15 (today) vs 16. | **16px** (stops iOS focus-zoom). |
| 13 | Proponer "+" button style. | Out of scope here (C PR 2). Tab bar keeps `text-tab` role. |
| 14 | Uppercase small labels (iOS) vs lowercase. | Lowercase. Decided. |
| 15 | Old critique said "keep old names as aliases one PR". | Aliases live only for PR 1 and are deleted in PR 2 (migrate callers, then delete legacy). A unit test guards against re-adding arbitrary sizes. |

## 2. Type roles (px, not rem). Tracking in em.
| Class | Size / line | Weight | Tracking | Case | Default colour |
|---|---|---|---|---|---|
| `text-display` | 40 / 42 | 600 | -0.035 | lowercase (UI phrase) | primary |
| `text-title` | 32 / 36 | 600 | -0.025 | lowercase UI phrase | primary |
| `text-title-detail` | 26 / 30 | 600 | -0.02 | UI phrase lowercase, names/titles as written | primary |
| `text-heading` | 17 / 22 | 600 | -0.01 | as written | primary |
| `text-body` | 16 / 22 | 400 | 0 | as written | primary (secondary for descriptions) |
| `text-row` | 16 / 21 | 500 | 0 | as written | primary |
| `text-secondary` | 14 / 20 | 400 | 0 | as written | secondary |
| `text-label` | 14 / 18 | 500 | 0 | lowercase | secondary |
| `text-caption` | 13 / 17 | 400 | 0 | as written | tertiary |
| `text-section` | 13 / 16 | 600 | +0.06 | lowercase | tertiary |
| `text-button` | 16 / 20 | 600 | 0 | lowercase | on-button |
| `text-button-sm` | 14 / 18 | 600 | 0 | lowercase | on-button |
| `text-tab` | 11 / 14 | 500 | 0 | lowercase | tertiary, primary when active |
| `text-stat` | 32 / 32 | 700, tabular | -0.02 | n/a | primary (panel numbers only) |

Rules:
1. Role utilities set size, line-height, weight and tracking. **Colour is never baked in** (it is always a separate `text-text-*` class), so there is no cascade fight. `SectionLabel`, `Button` and `ListRow` bundle role + colour.
2. No `font-*`, `text-sm/xs/lg/...` or `text-[Npx]` next to a role on the same element. One exception family: avatar initials (sized with the avatar) and emoji/check glyph tiles.
3. A section label is always quieter than the rows it labels (size, weight and colour all step the same direction). Only one 600-weight white text per block.
4. Meta never competes with titles. Reason lines are `text-caption` with weight 500 (`font-medium` is allowed on caption) and colour accent-reason.
5. Spacing carries half the hierarchy (see §1 row 4).
6. Case: see §0. Remove `lowercase` from anything that renders a person's name, an event title, a community name, a bio, a description or an aviso text.
7. Legacy mapping: `text-title-1`→`text-title`, `text-title-2`→`text-title-detail`, `text-headline`→`text-heading`, `text-meta`→`text-caption`, old `text-body` (15px)→`text-body` (16px) or `text-secondary` when it was a grey description line.

## 3. Colour roles for text
| Token | Value | On #0d0d0f / #18181b / #232326 | Use |
|---|---|---|---|
| `--text-primary` | #FFFFFF | 19.4 / 17.7 / 15.7 | titles, rows, body |
| `--text-secondary` | #B4B4BB | 9.4 / 8.6 / 7.6 | subtitles, descriptions, field labels |
| `--text-tertiary` | #8F8F97 | 6.0 / 5.5 / 4.9 | section labels, captions, timestamps, inactive tabs, **placeholders** |
| `--accent-reason` | #FFB87A | 11.5 / 10.5 / 9.3 | reason lines, text links in content |
| `--danger` / `--success` | unchanged | | destructive / positive only |
- Placeholders: `placeholder:text-text-tertiary`, no opacity (3.25:1 → 5.5:1).
- Hero (on the cover gradient): title white, meta and type label `text-white/92`, plus a bottom scrim so text passes 4.5:1. Frosted card ink body at 75%+ (use full `--glass-ink`).
- `text-text-muted/NN` opacity variants are removed; there is no opacity on text greys.

## 4. Button hierarchy
| Variant | Look | Use |
|---|---|---|
| `primary` | solid white, #0D0D0F text | the one main action of the screen/area |
| `secondary` | transparent, 1px `white/25` outline, white text, pill | the second action; list "voy" |
| `tertiary` | no fill, secondary-colour text, 600, hover `white/5`, 44px hit area | text links: sumar, cancelar, cambiar, atrás |
| `danger` | danger text on danger-surface pill | destructive. Always last, never next to a primary of equal width |
Sizes: `lg` 54px (`text-button`), `md` 44px and `sm` 36px (`text-button-sm`, 44px hit via `min-h-11` where the call site needs it). `ghost` is renamed `tertiary` and the single caller migrated. Press: scale .97, 100ms, transform only.

`SectionLabel` (`components/ui/section-label.tsx`): `<h2>` (or a chosen tag), `text-section text-text-tertiary`, optional right `action` slot (`text-label`, secondary, 44px hit), `spacing` prop ("group" 32 above / "form" 28 above), 8 below.

## 5. Per-screen role map (what the sweep applies)
- Page titles: root → title; under a tab → title-detail (PageHeader). Subtitle → secondary (14). Onboarding/auth/welcome questions → display.
- vos (layout untouched in this run): section headers (`HubSection`) → SectionLabel; row titles → row 16/500; meta → caption; name → title, case preserved.
- Feed (layout untouched): hero title → title-detail 600 as written, type label and meta → caption/secondary on white/92, reason → caption 500 accent; list title → heading; list meta → caption; reason → caption 500 accent; list "voy" → secondary outlined; "sumar" → tertiary; promo title → label.
- Plan detail: title → title-detail as written; facts dd → row, dt → caption; description → body secondary; frosted body at ink.
- Forms: FormSection title → SectionLabel; field label → label; inputs 16; hints → caption; radio-card title → row, hint caption.
- Lists/avisos: day headers → SectionLabel; title unread 600/read 400 secondary; body secondary; time caption.
- Panel: stat number → stat; stat label → label; headers → SectionLabel.
- Tabs → tab; chips/segmented → button-sm; badges → caption 500.

## 6. Motion (applied in PR 8)
Press 100ms down / 160 up, scale .97; RSVP crossfade 160; toast 220/160; sheet 320/220 (exists); filters crossfade 160 with no vertical movement; nothing animates width, height, top or margin; reduced motion honoured (exists in polish.css).

## 7. PR plan (numbered; each small, `ci` + `db` green, Emi's standing OK to merge)
Foundation (this run):
1. **Tokens + primitives.** Role utilities, text colour tokens (aliases for the old two), placeholder fix, Button variants (primary/secondary outline/tertiary/danger), `SectionLabel`, unit tests.
2. **Sweep.** Map every `text-sm/xs/lg/[Npx]`, `font-*`, legacy role and grey onto roles across app and components; list "voy" outlined, "sumar" tertiary; delete aliases; add a source guard test (no arbitrary sizes, no legacy classes, no `text-text-muted/sub`).
3. **Case fix.** Remove forced `lowercase` from names, event titles and community names (profile, members, plan detail, ayuda/por-que/ticket, check-in, community links).
Next (other engineers/runs, from the critiques):
4. Drift fix and bottom tab bar (5 slots, centred proponer, avisos tab). In progress elsewhere.
5. Settings primitives (SettingsGroup, SettingsRow, icons, ProfileHeader, FocusCard, OrganizerCard) then ajustes screen, tu perfil screen, new vos (V PRs 1-4).
6. Subpage cleanup, panel navigation and lists (V PRs 5-9).
7. Feed hierarchy, EventRow + hero card, plan detail sticky RSVP, mis planes, skeletons, proponer (C PRs 3-8).
8. Onboarding + feedback + login polish, then the motion pass (C PRs 9-10).

## 8. Open items for Emi
- 650 weight and optical sizing (`opsz`) skipped for now. Say the word to try them.
- Avisos as a tab (C) and a gear → ajustes (V) are layout PRs, not part of this foundation.
