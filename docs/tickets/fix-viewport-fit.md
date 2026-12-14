# Fix: viewport-fit=cover

**Status:** in review. Branch `ticket/fix-viewport-fit`.
**Why:** design-01 (#80) was meant to add `viewport-fit=cover`, but `export const viewport` in `app/layout.tsx` only had `themeColor`. Every `env(safe-area-inset-*)` in the app (tab bar, sticky continue button, sheets) therefore resolved to 0 on iPhone.
**Change:** `viewportFit: "cover"` in the root viewport. Checked in the rendered HTML (`<meta name="viewport" ... viewport-fit=cover>`); a unit test is not possible because next/font does not load under vitest.
