# Vehicle Log: art direction (approved: "Dusk + lilac")

Quality rules: `docs/DESIGN.md`. Where that document gives example colours, sizes or shapes, this one wins. Values live in `src/design/tokens.ts`.

## Brief

Clear, simple and elegant, with some flair. Easy to use one-handed at a petrol pump. The principles of good iOS apps, but its own look.

**What makes it recognisable**
1. **Navy header on every screen, content on a rounded sheet riding up over it.** The same in light and dark; on desktop the sidebar is the same navy.
2. **One accent, lilac** (`#CFC2FF`), used only where it can sit on navy. On light pages charts use its deeper version (`#6A57C7`).
3. **Big figures.** The odometer is the largest thing in the app. Type is Onest; it has no rupee sign, so a one-glyph font (`src/design/rupee.css`) supplies it.
4. **Soft shapes:** pills for controls, 24 px cards, 32 px sheet.
5. **Charts you can touch:** mileage capsules on Home, month bars on Reports. Tapping one updates the figures beside it.
6. **Status rings:** each reminder's ring shows how much of its interval is used, red when overdue, amber when close.
7. **Floating tab bar with a round add button** on phones and tablets.

**Tried and rejected:** pictures of vehicles, a near-black "luxury" look, serif and pastel styles, and orange or peach accents.

## Layouts

| Width | Layout |
|---|---|
| under 740 | one column, bottom sheets |
| 740 and up | two columns, details in a side panel, forms as centred dialogs |
| 1080 and up | sidebar, the log as a sortable table |
| 1240 and up | table plus side panel |

## Where things are

- `docs/design/`: the approved mockups, as pictures and as a working prototype.
- `src/ui/`: components, with `ui.css`. Open the dev server at `#gallery` to see them all.
- `src/screens/`: screens. `App.tsx` owns the one sheet every form and detail opens in (`Task` in `shell.tsx`).
- `src/app.css`: screen layout.
