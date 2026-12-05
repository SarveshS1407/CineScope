# Release screenshots

These screenshots were captured during the 2026-12-05 release verification run. Browser screenshots came from Playwright with the local Express/Vite server and current guest District data. The homepage capture shows all 10 titles in that live Chennai response. Detail and seat screenshots use one current Mayan: Beyond the Shadows screening; seat data and pricing are provider-returned and may change.

The `android-*.png` screenshots came from a clean install of the final debug APK on an API 35 arm64 emulator. That APK intentionally had no `VITE_API_BASE_URL`: the splash/sign-in therefore show the typographic fallback, and the homepage clearly reports that live listings need a connection. They are evidence of the current offline package limit, not the web appearance.

Files:

- `splash.png`, `sign-in.png`, `city-selection.png`, `homepage.png`
- `movie-details.png`, `seat-map-2d.png`, `auditorium-3d.png`, `booking-summary-preview.png`
- `android-splash-offline.png`, `android-sign-in-offline.png`, `android-city-selection.png`, `android-home-offline.png`
