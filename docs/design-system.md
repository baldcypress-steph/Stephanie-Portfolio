# Design System

Airy, glassmorphism portfolio. Cool whites and soft silvers with subtle ambient brand gradients, translucent surfaces, and restrained typography. The overall feel is light, editorial, and product-precise.

Everything below is defined in `src/styles.css`. If this file and the CSS disagree, the CSS wins: fix this file.

## Tokens

Hex and RGBA CSS variables in `:root`, exposed to Tailwind via `@theme inline`. Use the semantic utilities (`bg-background`, `text-muted-foreground`, `bg-card`, `border-border`), never a hardcoded colour.

| Token | Value | Use |
| --- | --- | --- |
| `background` / `foreground` | `#fafafa` / `#333333` | Page surface + high-contrast text |
| `card` / `card-foreground` | `#ffffff` / `#333333` | Raised surfaces, case study cards |
| `primary` / `primary-foreground` | `#333333` / `#fafafa` | Ink: primary buttons, strong emphasis |
| `secondary` / `secondary-foreground` | `#f4f4f6` / `#333333` | Muted interactive surfaces |
| `accent` | `#421bcf` | Brand purple: link hovers, focus rings, eyebrows, numbers |
| `muted` / `muted-foreground` | `#f1f1f4` / `#6b7080` | Secondary surfaces + secondary text (passes WCAG AA) |
| `border` / `input` | `#e2e4e9` | Hairlines, dividers, neutral card edges |
| `--radius` / `--radius-card` | `12px` / `20px` | Images and buttons / every card, panel and table |

## Typography

### Fonts

- **Unbounded** (display): headings, quotes, numbers. Loaded at weights 300–700.
- **DM Sans** (text): body, UI, captions, labels. Loaded at weights 300–700, roman and italic.

Both load from Google Fonts in `src/routes/__root.tsx`. Every weight used on the site is loaded, so the browser never fakes bold.

### Text styles

These ten styles are the only text styles on the site. Each one is a utility in `src/styles.css` (section 4, "Type Scale") that sets font, size, weight, line-height and letter-spacing together.

- In components: `className="type-h2 text-foreground"`.
- In case study CSS: `@apply type-h2;`.
- Colour is always set separately.

| Style | Font | Size | Weight | Line-height | Tracking | Use |
| --- | --- | --- | --- | --- | --- | --- |
| `type-display` | Unbounded | 36 → 60 (sm) → 72px (lg) | 400 | 0.95 | -0.025em | The one page title per page (`h1`): home hero, About, case study titles, 404 |
| `type-h2` | Unbounded | 24 → 30px (md) | 400 | 1.15 | -0.025em | Section headings |
| `type-h3` | Unbounded | 20px | 400 | 1.25 | -0.02em | Sub-sections, featured card titles, snapshot headlines, before/after titles |
| `type-h4` | Unbounded | 16px | 400 | 1.3 | -0.01em | Titles inside small cards and lists, table headers, footer name |
| `type-lead` | DM Sans | 18 → 20px (sm) | 400 | 1.6 | 0 | Hero subtitles and intro paragraphs |
| `type-quote` | Unbounded | 20px | 300 | 1.45 | -0.01em | Pull quotes, testimonials, bridge sentences between sections |
| `type-body` | DM Sans | 16px | 400 | 1.7 | 0 | Paragraphs and lists |
| `type-small` | DM Sans | 14px | 400 | 1.55 | 0 | UI text (nav, buttons, links, tabs), card descriptions, tables, dense card text |
| `type-caption` | DM Sans | 13px | 400 | 1.5 | 0 | Figure captions, attributions, hints, legends, journey map cells, tooltips |
| `type-label` | DM Sans | 12px | 600 | 1.4 | 0.16em, uppercase | Eyebrows, metadata labels, "Key takeaway", "Why", "Before/After" |

Breakpoints: `sm` 640px, `md` 768px, `lg` 1024px.

### Rules

1. **No one-off sizes.** Don't use `text-sm`, `text-[13px]`, `leading-*`, `tracking-*` or a raw `font-size` for text. Pick a style. If none fits, add a style here and in the CSS, rather than a one-off.
2. **Weight is the only tweak.** `font-semibold` can go on `type-small` or `type-body` for interactive text (nav, buttons, text links) and emphasis. Italic is allowed for quoted speech. Don't change size, line-height or tracking on a style.
3. **Labels look the same everywhere.** Uppercase labels are always `type-label`. They're muted by default, or accent for section eyebrows and "Key takeaway" / "Why" / "After".
4. **Numbers.** Numerals use Unbounded 400 in accent (or foreground in bar charts), at the size of what they sit next to. The exceptions are the part numbers in multi-part case studies (48 → 60px at md) and result metrics (30px).
5. **Wordmark.** The header logo is Unbounded 400, 16 → 20px (sm). It's a logo, not a text style.
6. **SVG diagrams** (floor plan) use the caption and label sizes as `font-size` only, since SVG text has no line-height.
7. **Reading width.** Cap long-form text at `max-w-[65ch]`.

## Custom Utilities & Glass Surfaces

Registered in `src/styles.css` with `@utility`:

- **`glass-card`**: white gradient (`rgba(255,255,255,0.9)` to `rgba(250,250,252,0.5)`), 24px backdrop blur, `rgba(255,255,255,0.6)` border, soft shadow.
- **`hover-card`**: case study card hover: lifts 0.25rem with a deeper shadow.
- **`btn-primary` / `btn-secondary`**: buttons, weight 600, `scale(1.01)` on hover and `scale(0.98)` on press. Pair with `type-small` for size.
- **`interactive`, `hover-lift`, `link-hover`**: shared transitions.
- **`pastel-glow-blue` / `-slate` / `-purple`**: ambient blurred auras. The pages currently draw their glows with Tailwind's `bg-blue-50` / `bg-purple-50` and a blur instead.

## Layout

- **Container**: `mx-auto w-full max-w-6xl px-5 sm:px-8`.
- **Long-form column**: `max-w-2xl`.
- **Section rhythm**: `py-16 sm:py-24`.
- **Grids**: 1 column on mobile → 2 at `sm` → 3 at `lg`.

## Responsive Rules & Accessibility

- Mobile-first; check at 360px, 768px and 1280px with no horizontal page scroll.
- Light mode only.
- Muted text `#6b7080` and white on `#421bcf` both pass WCAG AA.
- Respect `prefers-reduced-motion: reduce` in every transition.

## Motion

Subtle only: 150–300ms ease-out transitions (`cubic-bezier(0.22, 1, 0.36, 1)`) for hover states, small scale changes and page routing. No parallax or scroll-jacking.
