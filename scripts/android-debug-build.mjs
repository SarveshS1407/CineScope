import { config as loadEnv } from 'dotenv';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

loadEnv();

const apiOrigin = process.env.VITE_API_BASE_URL?.trim();
let apiUrl = null;
if (apiOrigin) {
  try {
    apiUrl = new URL(apiOrigin);
  } catch {
    throw new Error('VITE_API_BASE_URL must be a valid HTTPS origin.');
  }

  if (
    apiUrl.protocol !== 'https:' ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.pathname !== '/' ||
    apiUrl.hostname === 'localhost' ||
    apiUrl.hostname === '127.0.0.1' ||
    apiUrl.hostname === '0.0.0.0' ||
    apiUrl.hostname.endsWith('.local')
  ) {
    throw new Error(
      'VITE_API_BASE_URL must be a public, credential-free HTTPS origin without a path or localhost host.',
    );
  }
} else {
  console.warn(
    'Building an offline-capable debug APK without VITE_API_BASE_URL. Live listings and account services will remain unavailable in the app until a deployed CineScope HTTPS API is configured.',
  );
}

const sdkPath =
  process.env.ANDROID_SDK_ROOT ||
  process.env.ANDROID_HOME ||
  path.join(os.homedir(), 'Library', 'Android', 'sdk');
if (!existsSync(path.join(sdkPath, 'platform-tools', 'adb'))) {
  throw new Error('Android SDK not found. Install Android SDK platform-tools and set ANDROID_SDK_ROOT.');
}

if (apiUrl) {
  const healthResponse = await fetch(`${apiUrl.origin}/api/health`, {
    signal: AbortSignal.timeout(8_000),
  });
  if (!healthResponse.ok) {
    throw new Error(`CineScope API health check failed with HTTP ${healthResponse.status}.`);
  }
  const health = await healthResponse.json();
  if (health.service !== 'cinescope-api') {
    throw new Error('VITE_API_BASE_URL did not respond as the CineScope API.');
  }
}

const env = {
  ...process.env,
  ANDROID_SDK_ROOT: sdkPath,
  ANDROID_HOME: sdkPath,
  VITE_API_BASE_URL: apiUrl?.origin ?? '',
};

function run(command, args, cwd = process.cwd()) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited with status ${result.status}.`);
  }
}

run('bun', ['run', 'lint']);
run('bun', ['test']);
run('bun', ['run', 'build']);
run('bunx', ['cap', 'sync', 'android']);
run('./gradlew', ['assembleDebug'], path.join(process.cwd(), 'android'));

const apkPath = path.join(process.cwd(), 'android/app/build/outputs/apk/debug/app-debug.apk');
const namedApkPath = path.join(process.cwd(), 'android/app/build/outputs/apk/debug/CineScope-debug.apk');
copyFileSync(apkPath, namedApkPath);

console.log(
  `Debug APK ready: ${namedApkPath}`,
);
