# Android packaging

CineScope uses Capacitor 8 to package the existing React app. The Android project lives in `android/`; the web app remains the source of the user interface.

## Prerequisites

- Bun, matching `bun.lock`.
- Android Studio and Android SDK platform/build tools. Capacitor supports Android API 24 and newer; an emulator image must be API 26 or newer.
- A deployed CineScope API reachable at a public HTTPS origin to use live account and cinema services.
- Authorized provider credentials configured on the server. API credentials and signing keys must never be copied into the web bundle or repository.

## Debug APK

To include live backend access, set `VITE_API_BASE_URL` in the local `.env` or build environment to the HTTPS origin that serves the CineScope API. It must be an origin with no path, such as the scheme and host only. When configured, the build script checks `/api/health`, the origin scheme, and the SDK before building. If it is unset, the script still builds a debug APK; account, discovery, and other API-backed services show unavailable states in the app. The native client never falls back to localhost.

```bash
bun install --frozen-lockfile
bun run android:debug
```

The APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`; a convenience copy named `CineScope-debug.apk` is created beside it for sharing. Install on an attached device with:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Without a public API origin, the APK can verify the native shell and offline navigation but cannot verify account, live discovery, or booking-provider journeys. A connected device or emulator is required to verify installation and device behavior.

The latest offline debug build was installed on an API 35 arm64 emulator after clearing app data. Splash, sign-in, Chennai city selection, and the homepage rendered; the homepage truthfully showed that live listings need a connection. The offline splash uses the typographic fallback because the native bundle has no API origin and cannot request the real District poster collage. The web app's live District poster collage was separately verified in Chrome. No APK live listing, seat-map, or booking journey was possible without the public API origin. The APK is for testing only and uses Android's debug signing key.

## Release signing

1. Build and sync the web app with the production HTTPS API origin.
2. Open the Android project with `bun run android:open`.
3. In Android Studio, choose **Build → Generate Signed Bundle / APK → APK** and create or select a private signing key stored outside this repository.
4. Select the release variant and generate the APK. Keep the keystore and passwords in a secure local secret store; never commit them.
5. Verify the signed artifact with Android's `apksigner verify --verbose <apk-path>` before distribution.

Do not use debug signing for public distribution. The checked-in Android project intentionally contains no release key or credentials.
