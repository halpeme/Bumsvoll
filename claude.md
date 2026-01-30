# CLAUDE.md - Bumsvoll Giesing

## Overview
Bar website with 2 minigames and highscore system.

**Tech:** Vanilla HTML/CSS/JS + PHP backend
**Live:** https://bumsvoll-giesing.de
**Bar:** Zugspitzstraße 19, 81541 München

## File Structure
| File | Content |
|------|---------|
| `index.html` | Main SPA: HTML, CSS, JS + Beer Catcher game |
| `minigames.js` | Beer Jump game (Doodle Jump-style) |
| `highscore.php` | Highscore API (GET/POST) |
| `highscores.json` | Beer Catcher scores |
| `highscores_beerjump.json` | Beer Jump scores |
| `Beer.png`, `logo.webp` | Game/site assets |
| `walbaum-fraktur/` | Custom font (4 variants) |
| `impressum.html`, `datenschutz.html` | Legal pages |

## Games
**Beer Catcher** (in `index.html`): Moorhuhn-style click game, 60s, 10 wave types
**Beer Jump** (in `minigames.js`): Doodle Jump clone, 5 platform types, canvas-based

## Highscore API
**GET:** `highscore.php?game=beer|beerjump[&daily=true]` → top 10 JSON array
**POST:** `{game, name, score}` → validates & saves (max 15 chars, profanity filter)
**Retention:** Top 10 permanent, others 7 days

## Deploy to Server
```bash
curl.exe -T "index.html" "ftp://hosting211382:VSHrfxzrwf7e75%23%25@91.204.46.97/bumsvoll-giesing.de/httpdocs/index.html"
curl.exe -T "minigames.js" "ftp://hosting211382:VSHrfxzrwf7e75%23%25@91.204.46.97/bumsvoll-giesing.de/httpdocs/minigames.js"
curl.exe -T "highscore.php" "ftp://hosting211382:VSHrfxzrwf7e75%23%25@91.204.46.97/bumsvoll-giesing.de/httpdocs/highscore.php"
```
**Note:** Use `curl.exe` on Windows. Password special chars URL-encoded as `%23%25`.

## Mobile/Browser Notes
- Safari iOS: viewport fixes applied for contact section
- Touch support: pointer events, zoom prevention
- Responsive: 768px/480px/320px breakpoints
- Canvas for Beer Jump, CSS transforms for Beer Catcher

## CRITICAL RULES
1. **NEVER overwrite highscore files** without backing up from server first
2. Highscore workflow: FETCH existing → MERGE new → SAVE
3. **NEVER test POST on live server** - use local PHP setup
4. Test mobile responsiveness before deploy
