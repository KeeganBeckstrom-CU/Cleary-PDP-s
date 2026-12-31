# Cleary Pitching

The live site is built with Blood. **Do not edit `index Cleary.html`, `index.html`, `sw.js`, `version.json` or any file with a fingerprint in its name at the top level.** They are generated.

- Edit `app/index Cleary.html` for the app itself, `screens/` for the title bar, bottom bar and styling on top, and `static/sw.js` for the service worker.
- Then run `./build.sh` and commit everything it changed. It sets the build number, so phones update themselves.
- If the build stops with "the app changed: edit '...' matched 0 times", the code it improves was reworded: update that line in `builder/main.blood`.
- If a background picture changes, remake its `.webp` in `static/`.
- Team settings (names, cache, pictures) are in `builder/site.blood`. Cleary-PDP-s and WLN-Pitching use the same builder; make builder changes in both.
- `push/` and `.github/` are not part of the build.
