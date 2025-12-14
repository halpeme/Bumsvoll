# Bumsvoll Giesing - Project Documentation

## Project Overview
This project is a single-page website for "Bumsvoll Giesing", a bar in Munich. The main feature is a "Beer Mini-Game" (Bier) where users catch beers to score points.

## File Structure
- `index.html`: The main file containing HTML, CSS, and JavaScript. The game logic is embedded here.
- `Beer.png`: Asset for the beer game.
- `logo.webp`: Website logo.
- `instagram.jpg`: Instagram icon.
- `walbaum-fraktur/`: Directory containing custom fonts.

## Server Connection
**Protocol:** FTP / SFTP
**Host:** 91.204.46.97
**User:** hosting211382
**Password:** VSHrfxzrwf7e75#%
**Path:** `bumsvoll-giesing.de/httpdocs/`

### Upload Command
To upload the `index.html` file to the server, use the following command:
```bash
curl -T "index.html" "ftp://hosting211382:VSHrfxzrwf7e75%23%25@91.204.46.97/bumsvoll-giesing.de/httpdocs/index.html"
```
*Note: The password contains special characters (`#` and `%`) which must be URL-encoded as `%23` and `%25` respectively in the curl command.*

## Beer Mini-Game Implementation
The game is implemented in vanilla JavaScript within `index.html`.

### Key Components:
- **Wave System:** The game progresses through different "waves" of beers.
- **Wave Types:**
  - `normal`: Standard movement.
  - `ghost`: Transparent, fast beers.
  - `boss`: Giant beer with 10 lives and a health bar.
  - `tiny`: Small, fast beers.
  - `swarm`: Many medium beers.
  - `dizzy`: Spinning beers.
  - `drunk`: Erratic, wobbly movement with color shift.
  - `blinker`: Beers that fade in and out.
- **Difficulty:** Scales progressively with each catch.
- **Beer Class:** Handles movement, rendering, and interaction for individual beers.
- **Game Loop:** Managed via `requestAnimationFrame`.

### Recent Changes:
- Implemented 8 distinct wave types.
- Added "Dizzy", "Drunk", and "Blinker" waves.
- Fixed code duplication in `Beer` constructor.
- Improved mobile responsiveness (font sizes).
- Prevented scrolling during gameplay (`overflow: hidden`).
- Moved game start button to top-right.

## Future Tasks
- Monitor game performance on older devices.
- Potential new wave ideas if requested.

## CRITICAL RULES
- **NEVER overwrite or delete highscore files** without first backing up existing data from the server
- When adding scores, always FETCH existing scores first, then MERGE the new score, then save
