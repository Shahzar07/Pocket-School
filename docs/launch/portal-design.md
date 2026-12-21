# Portal design and interaction notes

## Type and theme

Geist handles interface text, numbers and forms. Archivo at 110–112% width gives the main headings their wider profile. Keep the Noto fallback families for Arabic, Hebrew and Tamil. The public landing page and dashboard share the same typography. Existing tenant colour overrides and the dark theme still control interface surfaces.

## Component sources

The registry components below are source adaptations. The local implementations keep the app's existing controls, permissions and data sources. Only the long-wait border requires a new npm dependency. No Pro credentials are required.

| Source | Integration |
| --- | --- |
| [Kobra](https://kobra.systems/r/morphing-icons.json) | The menu glyph and path interpolation from the free morphing icon set are in components/motion/menu-icon.tsx. |
| [affectUI](https://www.affectui.com/r/badge.json) | The free status badge displays publish options, excluded lessons and outstanding task counts. |
| [EvilCharts](https://evilcharts.com/r/recharts-chart.json) | A reduced responsive container and gradient area chart render seven rolling daily buckets. The total beside the chart spans 30 days. |
| [Libraries.dev](https://libraries.dev/beam) | The border-beam package decorates a long save or Studio launch after three seconds. |
| [Bencho](https://bencho.dev/blocks/filter-chips) | The plus-to-check interaction was reimplemented for the single-choice course filters. |
| [BoardUI](https://www.boardui.com/r/skeleton.json) | Content-shaped skeletons use local colour variables and a mirrored sheen for right-to-left text. |
| [beUI](https://beui.dev/r/tabs.json) | The spring indicator follows the selected mobile link. Base UI measures the shared tab indicator and retains keyboard support. |
| [Transitions.dev](https://transitions.dev/studio.html?lib=button-press-and-hover) | The press and hover timing pattern is adapted in app/interactions.css. |
| [Arc UI](https://uiarc.dev/r/arc-motion-tokens.json) | The responsive spring moves the current marker in the sidebar and course editor. |

## Review checklist

- Use the same demo records in light and dark mode. Check the retry state, empty state and populated signup chart. Clear a search while a request is in flight.
- At phone widths, open and dismiss the public menu and switch between Studio steps. Check the warning for excluded drafts before publishing.
- Disable animation at operating system level. Open the dashboard with a keyboard and check current-page and current-step indicators. Check a tab list with arrow keys and compare the selected tab with the displayed panel.
- Before rollout, test with signed-in school accounts and a real saved lesson. The visual review uses sample records.

## MIT notice for adapted open-source components

Copyright (c) the respective affectUI, EvilCharts, beUI and Arc UI authors and contributors.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions.

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
