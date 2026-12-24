# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML website for ki-automatisierer.com, an independent German landing page about AI agents for businesses, by Oliver Kießler. The site consists of plain HTML files with a shared `styles.css` and no build process.

## Hard Rules

- **No `n8n`.** The word `n8n` and any workflow/automation marketing must not appear anywhere: not in text, meta tags, Schema.org, comments, or the sitemap. Verify with `grep -ri n8n` (no matches outside `.git`).
- **Standalone site.** No links or references to ki-automatisierer-koeln.de. The two sites are independent. External references go only to `https://oliver-kiessler.de/de/index.html` and `https://oliver-kiessler.de/en/index.html`.
- **No operation, no support.** Oliver develops and implements agents. He does not run them and offers no support. There is no page about operation, and the word "Betrieb" is avoided because it also means "company". Never write or imply otherwise, including meta tags, Schema.org, footer, and `og-image.png`.
- **No invented facts.** No numbers, customer names, references, certificates, or project examples that cannot be verified. State things generally and without figures.
- **Do not delete** the redundant files `Website/`, `favicon2.ico`, and `.DS_Store`; only suggest cleanup.

## File Structure

- `index.html` — Landing page: what an agent does in operation, two service blocks (skill development, implementation), division of work between Oliver and the client, contact CTA
- `skill-entwicklung.html` — How an agent's capabilities are defined, bounded, tested, and evolved. A skill is introduced as a process, small skills combine into larger ones (`.nest` graphic), agents handle problems where a rigid process stops, then tasks, tools, context, quality checks
- `implementation.html` — Connecting an agent to existing systems and data sources, including the building blocks (Skills and CLIs that Oliver develops, MCP servers that agents use, and the environment) and a short closing section on what clients should watch once the agent runs. Describe the building blocks from the agent's point of view. Hermes Agent, Orca and T3 Code are only examples of environments, never write that Oliver uses them
- `einsatzfelder.html` — Use cases: support and error analysis (a task for the client's agent, not a service Oliver offers), internal knowledge work, backoffice, research and reports
- `impressum.html` — German legal imprint (content unchanged)
- `datenschutz.html` — German privacy policy, specific to this site (GitHub Pages, Proton Mail, TidyCal, Google Meet). Update it whenever a service is added or removed
- `styles.css` — Shared stylesheet, all design tokens in `:root`
- `js/site.js` — Navigation, illustration playback, scene lifecycle (visibility, pause button, reduced motion)
- `js/scene.js` — WebGL2 paper scenes, one vertex shader with several formations
- `js/scene-math.js` — Pure camera math, unit-tested in `tests/`
- `sitemap.xml` — XML sitemap for search engines
- `robots.txt` — Unchanged
- `CNAME` — GitHub Pages domain configuration (unchanged)
- `.nojekyll` — Unchanged

## Design System

- **Idea:** office paper. Loose sheets become sorted ones. Sharp corners, no pills, no gradients.
- **Color:** carbon blue `--blue` plus carbon copy paper colors. **No orange or warm terracotta tones, no Cologne theme.** Each service owns one paper color in navigation, home page and its own page: Skills yellow, Implementation pink, Einsatzfelder sky. Mint is a free accent.
- **Type:** Archivo (variable width) for headings, Instrument Sans for text. Emphasis in an `<h1>` is `<em>`, which switches to the wide cut instead of changing the color.
- **Scenes:** `<canvas class="scene" data-scene="sort|rolodex|ribbon|towers|tower">`. Sheet positions are a pure function of index and time. Colors are read from the CSS properties `--scene-ground` and `--sheet-0` to `--sheet-4`, which must be hex values.
- **Motion:** sheets arrive askew and get straightened. Everything respects `prefers-reduced-motion`, and every hero has a pause button.

## Development Notes

- No build tools, package managers, or frameworks; no external CDNs, no trackers
- All styling is in `styles.css`; HTML files are semantic and mobile-first (usable from 360px)
- Scripts are plain deferred files without modules, so the pages also work when opened from disk
- Unit tests: `node --test "tests/*.test.js"`
- Layout breakpoint is 900px, in `styles.css` and as `WIDE_LAYOUT` in `js/scene.js`
- Keyboard visibility via `:focus-visible`; sufficient contrast
- Content is German, "Sie" form, nationwide/remote positioning
- Each page has exactly one `<h1>`, its own `<title>`, `meta description`, canonical, Open Graph, and Twitter Card tags
- Contact is `mail@ki-automatisierer.com` (mailto) and always the primary button. The TidyCal appointment is only for getting to know each other ("Kennenlernen"), everything else happens in writing. Do not write that things are clarified in calls

## Deployment

Deployed via GitHub Pages (CNAME file present). No build or deployment commands needed — files are served directly as static HTML.

## Branches

`main` is the live site: every push to it is published immediately. Make changes on a new feature branch and merge into `main` or push it only when Oliver says so.
