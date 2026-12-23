# KMS design system

Source: the Figma file "KMS UI" (11 screens). Values were read from the file, not estimated.
Defined in `src/app/globals.css`; the font is loaded in `src/app/layout.js`.

Rule: use the classes below, not hex values. Tailwind's own scales are redefined, so `text-sm`
or `rounded-lg` already mean the design's sizes.

## Colour

| Role | Value | Class |
|---|---|---|
| Primary: buttons, links, active items | `#074dc0` | `bg-primary-600` `text-primary-600` |
| Primary hover | `#0641a3` | `bg-primary-700` |
| Primary soft: active nav, icon tiles, soft buttons | `#eaf3fd` | `bg-primary-50` |
| Page background | `#f4f4f8` | `bg-background` |
| Panels, cards, sidebar | `#ffffff` | `bg-white` / `bg-card` |
| Panel inside a panel, table header | `#f8f8fc` | `bg-gray-50` / `bg-surface-subtle` |
| Neutral chips, icon tiles | `#f1f2f5` | `bg-gray-100` |
| Progress track | `#eef0f3` | `bg-track` |
| Panel border, dividers | `#e5e7eb` | `border-gray-200` |
| Input and dropdown border | `#ccced4` | `border-gray-300` |

`blue-*` is the same scale as `primary-*`. Org branding (Org Settings) replaces `--primary-*`, so
never hard-code the blue: a custom-branded org would not get its own colour.

### Text

| Role | Value | Class |
|---|---|---|
| Titles, strong text | `#111827` | `text-gray-900` |
| Nav items, icons | `#1f2937` | `text-gray-800` |
| Chips, dropdown values | `#374151` | `text-gray-700` |
| Stat labels | `#4b5563` | `text-gray-600` |
| Descriptions, dates | `#6b7280` | `text-gray-500` |
| Uppercase labels | `#6b7085` (Figma has `#8a8fa3`, too faint for WCAG AA) | `text-(--overline)` |
| Placeholders | `#9ca3af` | `placeholder:text-gray-400` |

### Pills

| Meaning | Text | Background | Classes |
|---|---|---|---|
| Published, held, success | `#15803d` | `#e8f7ee` | `bg-green-50 text-green-700` |
| Pending, uncategorised, warning | `#b45309` | `#fef3e2` | `bg-amber-50 text-amber-700` |
| Due, overdue, error | `#b91c1c` | `#fdecec` | `bg-red-50 text-red-700` |
| Policies, knowledge categories | `#7c3aed` | `#f1ecfd` | `bg-violet-50 text-violet-600` |
| Related | `#0f766e` | `#e6f6f1` | `bg-teal-50 text-teal-700` |
| Department, info | `#074dc0` | `#eaf3fd` | `bg-primary-50 text-primary-600` |
| Needs action (stat cards); PowerPoint preview stage | `#ea580c` | `#fdf1e7` | `text-orange-600` / `bg-orange-50` |
| Neutral | `#6b7280` | `#f1f2f5` | `bg-gray-100 text-gray-500` |

## Type: Inter

| Role | Size / weight | Class |
|---|---|---|
| Page title | 26 / 700 | `text-2xl font-bold` |
| Stat number | 22 / 700 | `text-stat font-bold` |
| Card and section title | 15 / 600 | `text-section font-semibold` |
| Sidebar item, chat text | 14 / 500 | `text-nav font-medium` |
| Body, inputs, buttons | 13.5 / 400–600 | `text-sm` |
| Chips, stat labels, small buttons | 12.5 / 500–600 | `text-label` |
| Captions, dates | 12 / 400 | `text-xs` |
| Status and category pills | 11.5 / 500 | `text-pill font-medium` |
| Uppercase labels | 10.5 / 600, +0.6 spacing | `text-overline uppercase` |

New text sizes must also be added to `cn()` in `src/lib/utils.js`.

## Corners and shadows

| Use | Value | Class |
|---|---|---|
| Panels, cards | 14 | `rounded-xl` |
| Buttons, inputs, dropdowns | 10 | `rounded-lg` |
| Nav items, small buttons | 8 | `rounded-md` |
| Pills | full | `rounded-full` |
| Selected segment or tab | `0 1px 3px`, 8% | `shadow-soft` |
| Raised file badge | `0 2px 8px`, 10% | `shadow-medium` |
| Highlighted card, menus | `0 8px 24px`, 12% | `shadow-large` |

Panels have a border and no shadow.

## Theme

Light is the default for everyone, whatever the device setting. Dark stays available from the user
menu. The Figma file has no dark screens, so dark colours are our own.
