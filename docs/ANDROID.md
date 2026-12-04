# Android packaging

CineScope uses Capacitor 8 to package the existing React app. The Android project lives in `android/`; the web app remains the source of the user interface.

## Prerequisites

- Bun, matching `bun.lock`.
- Android Studio and Android SDK platform/build tools. Capacitor supports Android API 24 and newer; an emulator image must be API 26 or newer.
- A deployed CineScope API reachable at a public HTTPS origin.
- Authorized provider credentials configured on the server. API credentials and signing keys must never be copied into the web bundle or repository.

## Debug APK

Set `VITE_API_BASE_URL` in the local `.env` or build environment to the HTTPS origin that serves the CineScope API. It must be an origin with no path, such as the scheme and host only. The build script checks `/api/health`, the origin scheme, and the SDK before building.

```bash
bun install --frozen-lockfile
bun run android:debug
```

The APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`. Install on an attached device with:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

The current development checkout has no public API origin, so the guarded APK build cannot run here yet. A connected device or emulator is also required to verify installation and device behavior.

## Release signing

1. Build and sync the web app with the production HTTPS API origin.
2. Open the Android project with `bun run android:open`.
3. In Android Studio, choose **Build → Generate Signed Bundle / APK → APK** and create or select a private signing key stored outside this repository.
4. Select the release variant and generate the APK. Keep the keystore and passwords in a secure local secret store; never commit them.
5. Verify the signed artifact with Android's `apksigner verify --verbose <apk-path>` before distribution.

Do not use debug signing for public distribution. The checked-in Android project intentionally contains no release key or credentials.
