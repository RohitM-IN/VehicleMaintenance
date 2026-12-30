# Vehicle Log: design files

The approved design ("Dusk + lilac"): 49 screens for phone, tablet and desktop, light and dark. Everything needed to continue it is in this folder; no Claude artifact or account is required.

**Status, 27 Dec 2026:** approved, and built in `src/`.

## Start here

1. [`../ART_DIRECTION.md`](../ART_DIRECTION.md): the brief, what makes the look recognisable, and what was tried and rejected.
2. [`screens/`](screens/): a picture of every screen, named as in `screens.json`.
3. [`../DESIGN.md`](../DESIGN.md): general quality rules. Where it disagrees with the art direction, the art direction wins.

`../AUDIT.md` and the second half of `../VERIFY.md` describe the design before this one.

## Mockups or app: which is right?

The app. It was built from these mockups and has moved on since:

- **Colours, type, spacing, motion:** `src/design/tokens.ts`. Some greys and ambers there differ slightly from the mockups.
- **Components:** `npm run dev`, then open `/#gallery`.
- **Only in the app:** More > Units, the back swipe, pulling sheets down, sliding a finger along charts, the question before deleting an entry, and entries that need checking under More > Storage.

Use the mockups to design something new or try a bigger change. For a small change to an existing screen, work in the app.

## Files

| File | What it is |
|---|---|
| `prototype.dc.html` | The whole design: one working prototype with made-up data. `%%name%%` marks are filled in per screen. |
| `screens.json` | The 49 screens: size, theme and starting point of each, and its place on the canvas |
| `build.mjs` | Makes one file per screen in `out/` (not committed) |
| `runtime.js` | Lets those files run in an ordinary browser |
| `shots.mjs` | Retakes the pictures in `screens/` |

## Look at it

```bash
npm install
npm run design         # then open docs/design/out/index.html
```

Every screen works: tap, type, save. Add `?scheme=dusk` (light) or `?scheme=night` (dark) to a screen's address to switch theme. The Onest font loads from Google Fonts, so go online for the right look.

## Change it

- **All screens:** edit `prototype.dc.html`. Styles are at the top, then markup, then logic. `renderVals()` supplies every `{{name}}` in the markup; those are plain lookups, not expressions.
- **Add a screen:** add a line to `screens.json`.

| Field | Values |
|---|---|
| `page` | `app`, `forms`, `set`, `tab`, `desk` |
| `x`, `y`, `w`, `h` | place and size on the canvas, in px |
| `layout` | `ph` phone, `tab` tablet, `desk` desktop |
| `scheme` | `dusk` light, `night` dark |
| `screen` | `home`, `log`, `reports`, `rem`, `more`, `vehicles`, `backup`, `storage`, `account`, `auth` |
| `state` | empty, or `empty`, `nofuel`, `loading`, `offline`, `unsaved`, `error`, `busy`, `cloud` |
| `open` | what is open on top: empty, `fuel`, `service`, `reminder`, `vehicle` (add `:id` to edit, e.g. `fuel:f58`), `done:r1`, `sel:r1` (details), `pick` (vehicle switcher), `cf:del:v1`, `cf:restore`, `cf:out` |
| `kind` | which half of the log shows: `fuel` or `service` |

Then run `npm run design` and `npm run design:shots`. The second takes about half a minute, needs Edge or Chrome, and reports any screen that is blank or throws an error. To retake only some: `node docs/design/shots.mjs AddFuel MarkDone`.

## Put it on a Claude Design canvas

Optional, for editing visually or commenting. After `npm run design`:

1. Create an artifact of the **Design** type in your own account and read its `SKILL.md`.
2. Publish `out/project/canvas.json` and every `out/project/*.dc.html` to the same `project/...` paths. Leave out `support.js`: the canvas has its own.
3. Bring changes made on the canvas back into `prototype.dc.html` and `screens.json`. The repo is the master copy.
