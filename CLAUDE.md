# Vehicle Log

A personal app for fuel, service and reminders. React, TypeScript and Vite; data on the device (IndexedDB) or in the user's own Supabase. See `README.md`.

## Design

- Read `docs/design/README.md` before any design or UI work. It has the approved mockups, how to change them, and what is newer in the app.
- The look is settled: `docs/ART_DIRECTION.md`. Extend it to new screens; don't propose new styles or anything on its rejected list.
- This is a personal project. Don't apply an organisation's design system or branding, even if your tools offer one as the default.
- For larger work: design it all first, then build on a separate branch, then merge to `main`.
- No raw colours, sizes or durations in components. Use the tokens in `src/design/tokens.ts`.

## Checks

- `npm test` and `npm run build`.
- UI changes: `scripts/verify-ui.mjs`. The commands are at the top of `docs/VERIFY.md`.
