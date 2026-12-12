# Station stylesheets

How the CSS of this ground station is organised, and where new styles go. It follows the same scheme as the vyomsat.com website, so the documentation page carries the vyomsat.com header, drawer, footer and buttons with the same class names and the same cascade. Restructured in December 2026; the documentation content and the console did not change.

Basic and Advanced share everything here except the console files (`tokens/console.css`, `pages/console.css`, `overrides/console.css`), which belong to each edition. Keep the shared files identical in both repositories.

## How it is built and loaded

- Edit the files in `src/` only. The `.min.css` files next to this README are built from them.
- `src/bundles.json` lists every bundle and the source files in it, in cascade order.
- `npm run build:css` (`tools/bundle-css.js`) wraps each source file in the cascade layer named by its folder, minifies with lightningcss, writes `assets/css/<bundle>.min.css`, and stamps `?v=<content hash>` on every stylesheet and script link in `index.html` and `console/index.html`. Run `npm install` once first.

| Bundle | Loads on | Holds |
|---|---|---|
| `vendor` | documentation page | Bootstrap 5.3.3 and Phosphor icons 2.1.1, self-hosted and trimmed (see below) |
| `vyomsat` | documentation page | the vyomsat.com tokens, the page defaults, the header, drawer, footer and button components, `overrides/core.css`, `overrides/mobile.css` |
| `page-docs` | documentation page | `tokens/docs.css`, `pages/docs.css`, `overrides/docs.css` |
| `console` | console | `tokens/console.css`, `components/vs-shine.css`, `pages/console.css`, `overrides/console.css` |

The documentation page loads `vendor`, `vyomsat` and `page-docs`, in that order. The console loads `console` only.

## Cascade layers

Every bundle starts with the layer order, because the console loads its bundle alone:

```css
@layer vendor, tokens, base, components, pages, overrides;
```

A later layer always wins over an earlier one, whatever the selector weight. Inside one layer the usual rules apply: specificity first, then source order.

| Layer | Folder | What goes there |
|---|---|---|
| `vendor` | `src/vendor/` | Third-party CSS. Licence comments (`/*! ... */`) are kept at the top of the bundle. |
| `tokens` | `src/tokens/` | Custom properties only. Nothing that styles an element directly. |
| `base` | `src/base/` | Element defaults: `html`, `body`, links, headings. |
| `components` | `src/components/` | Anything shared: the vyomsat.com header, drawer, footer and buttons, and the station's own additions. |
| `pages` | `src/pages/` | The documentation page and the console. Beats every shared component. |
| `overrides` | `src/overrides/` | Declarations that used to carry `!important`. Transitional, see below. |

### Avoid `!important`

Inside cascade layers, `!important` runs in reverse: an important declaration in an early layer beats one in a later layer. So the source avoids it. The declarations that needed one now sit, as normal declarations, in the `overrides` layer, which comes last. A few keep `!important` because they must beat a style a script writes inline, which no layer can beat otherwise:

- `overrides/docs.css`: the 3D canvas size (three.js writes it inline) and the reduced-motion switch.
- `overrides/console.css`: the terminal font size on small screens (the console writes the size picked in settings inline).

Bootstrap's utility classes and Phosphor's font family keep their own `!important` in the vendor layer.

`overrides/docs.css` also holds the page's own button finish where it differs from vyomsat.com (the hover edge of the orange button, the light-mode ghost buttons). vyomsat.com keeps its button colours in its `overrides/core.css`, so the page's versions have to sit in the same layer to win. Fold both back into `components/buttons.css` once vyomsat.com does.

Treat `overrides/` as a list to shrink, not to grow. Do not add new entries.

## Files from vyomsat.com

These were copied by hand from the website repository (`static/css`, v69). When the vyomsat.com header, drawer, footer, buttons or tokens change, copy the change into both stations. Each file says where it came from in its first line.

- Whole files: `tokens/tokens.css`, `components/buttons.css`, `components/header-nav.css`, `overrides/mobile.css` (the phone tuning of vyomsat.com: 14px side gutters, tighter padding and slightly smaller type at 575.98px and below).
- Extracts, with only the rules the header, drawer and footer use, under the vyomsat.com file names: `components/panels-glows.css`, `iconography.css`, `layout-rhythm.css`, `glass-shine.css`, `theme-light.css`, `scroller.css`, `modifiers.css`, `reveal-utilities.css`, and `overrides/core.css` (which also keeps every button rule).
- `components/footer.css`: the footer part of `components/prose-404-footer.css`.
- `base/chrome.css`: the element defaults of `base/base.css`, scoped with `:where(.site-header,.drawer,.drawer-scrim,.site-footer)` so they weigh the same as on vyomsat.com but reach only the header, drawer and footer. The documentation keeps its own defaults in `base/base.css`.
- `vendor/bootstrap-5.3.3.station.css`: Bootstrap trimmed to the classes the header, drawer and footer use, with its element defaults (reboot) scoped the same way. To use another Bootstrap class, copy its rules from Bootstrap 5.3.3.
- `vendor/phosphor-*.css`: trimmed to the icons these pages and their scripts use. For another icon, copy its rule from the full file on vyomsat.com. The font files load from unpkg.

The header, drawer and footer markup is the vyomsat.com markup with absolute `https://www.vyomsat.com/` links. `assets/js/chrome.js` carries the hover menus and the drawer from the vyomsat.com `main.js`; Bootstrap's script (from jsDelivr, with its integrity hash) runs the dropdowns.

## Station files

- `tokens/docs.css`: tokens of the documentation page only: `--sec-*` (section panels), `--toc-*`, `--tile-bg`, `--tbl-*`, `--th-*`, `--td-*`, `--row-*`, `--id-*` (tables), `--ic-*` (inline code), `--code-*`, `--plate*` (diagrams), `--grad-tile`, `--red`, `--violet-ink`, `--red-ink`, and:
  - `--doc-top`: the header height the page was laid out for (76px, 66px on small screens). The hero padding, the sticky contents sidebar and the heading scroll margin use it, so the page stays where it was under the slightly taller vyomsat.com header.
  - `--doc-ease`: the page's easing (vyomsat.com's `--ease` is a different curve).
- `tokens/console.css`: the console's own palette (`--page`, `--panel`, `--line`, `--text` ...). The console does not load `tokens.css`, so these names never meet the site-wide ones.
- `base/base.css`: the documentation page defaults and the starfield behind it.
- `components/station-header.css`: the edition tag beside the logo and the GitHub link (Basic only).
- `components/vs-shine.css`: the glass shine of the console buttons (class `vs-shine`).
- `pages/docs.css`: the hero, the contents sidebar and the rendered README (section panels, lists, callouts, code blocks, tables, Mermaid diagrams), and the back-to-top button.
- `pages/console.css`: the console, in interface order.

## Tokens

- `tokens/tokens.css` is the vyomsat.com file: six groups (palette, dark theme, light theme, night panels, type and layout, Bootstrap bridge). Change it only to follow vyomsat.com.
- Never redefine a name from `tokens.css` in another file. A scope that needs its own values gets its own prefix, as above.
- Write no hex value that already exists as a palette token: `#FF6D00` is `var(--orange)`, `#E2E7ED` is `var(--night-text)`, and so on. Mermaid colours inside SVG data and one-off tints can stay literal.

## Light and dark mode

- The documentation page works as vyomsat.com does. `<html>` always carries `data-theme` and `data-bs-theme`, dark by default. The head script reads the `vs-theme` cookie first, then local storage, and sets light before the first paint. `docs.js` saves the choice to both. The cookie is shared by every vyomsat.com address, so the choice follows the reader between vyomsat.com and both stations.
- Prefer tokens over theme rules. When a rule needs a light version, write `html[data-theme="light"] .component {...}` at the end of that file, under `/* ---------- light mode ---------- */`.
- The hero stays dark in both themes. In light mode it takes the night tokens (`tokens.css`, group 4), like the hero on vyomsat.com.
- The console is dark only.

## Naming

- One prefix per component, short and lowercase with hyphens: `.toc-*`, `.doc-*`, `.hero-*`, `.code-*`, `.callout-*`, `.brand-tag`, `.nav-icon`.
- Variants are extra classes on the same element: `.btn-ghost`, `.callout-tip`.
- State classes are short and shared: `.open`, `.active`, `.show`, `.is-scrolled`, `.copied`.
- Do not style Bootstrap utility classes (`.d-none`, `.gap-3` ...) from component CSS. Add a component class instead.
- In the console, component rules use class selectors; IDs are for JavaScript and accessibility.

## Where a new style goes

1. Is it a value: a colour, size or radius? Use a token, or add one to `tokens/docs.css` or `tokens/console.css`.
2. Is it part of the header, drawer, footer or buttons? Change it on vyomsat.com first, then copy it here.
3. Is it something the station adds to the header? `components/station-header.css`.
4. Is it for the documentation page or the console? `pages/docs.css` or `pages/console.css`.
5. Never in `overrides/`.

Then run `npm run build:css`.

## Breakpoints

New rules use Bootstrap's breakpoints: `max-width:575.98px`, `767.98px`, `991.98px`, `1199.98px`, or `min-width:576px`, `768px`, `992px`, `1200px`. The documentation page also has older rules at 920px and 560px, and the console keeps its own (430 to 1800px). Avoid adding new ones.
