# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML website for ki-automatisierer.com, an independent German landing page about AI agents for businesses, by Oliver Kießler. The site consists of plain HTML files with a shared `styles.css` and no build process.

## Hard Rules

- **No `n8n`.** The word `n8n` and any workflow/automation marketing must not appear anywhere: not in text, meta tags, Schema.org, comments, or the sitemap. Verify with `grep -ri n8n` (no matches outside `.git`).
- **Standalone site.** No links or references to ki-automatisierer-koeln.de. The two sites are independent. External references go only to `https://oliver-kiessler.de/de/index.html` and `https://oliver-kiessler.de/en/index.html`.
- **No invented facts.** No numbers, customer names, references, certificates, or project examples that cannot be verified. State things generally and without figures.
- **Do not delete** the redundant files `Website/`, `favicon2.ico`, and `.DS_Store`; only suggest cleanup.

## File Structure

- `index.html` — Landing page: what an agent does in operation, three service blocks (skill development, implementation, operation), short process, contact CTA
- `skill-entwicklung.html` — How an agent's capabilities are defined, bounded, tested, and evolved: tasks, tools, context, quality checks
- `implementation.html` — Connecting an agent to existing systems and data sources, including the stack section (Hermes Agent, Orca, T3 Node, MCP)
- `agenten-betrieb.html` — The focus page: guardrails, monitoring and logging, cost control, rights and access, error cases and escalation, accountability
- `einsatzfelder.html` — Use cases: internal knowledge work, backoffice, research and reports
- `impressum.html` — German legal imprint (content unchanged)
- `datenschutz.html` — German privacy policy (content unchanged)
- `styles.css` — Shared stylesheet (same brand colors and fonts as the .de site)
- `sitemap.xml` — XML sitemap for search engines
- `robots.txt` — Unchanged
- `CNAME` — GitHub Pages domain configuration (unchanged)
- `.nojekyll` — Unchanged

## Development Notes

- No build tools, package managers, or frameworks; no external CDNs, no trackers
- All styling is in `styles.css`; HTML files are semantic and mobile-first (usable from 360px)
- Keyboard visibility via `:focus-visible`; sufficient contrast
- Content is German, "Sie" form, nationwide/remote positioning
- Each page has exactly one `<h1>`, its own `<title>`, `meta description`, canonical, Open Graph, and Twitter Card tags
- Contact is `mail@ki-automatisierer.com` (mailto)

## Deployment

Deployed via GitHub Pages (CNAME file present). No build or deployment commands needed — files are served directly as static HTML.

## Current Branch

Active work happens on `feature/ki-agenten`. Do not merge into `main` and do not trigger a deployment from this branch.
