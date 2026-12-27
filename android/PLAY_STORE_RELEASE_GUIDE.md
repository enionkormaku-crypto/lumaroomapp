# LumaRoom — Google Play Store Release Guide

This workspace includes **both** paths to publish LumaRoom on Google Play:

---

## Path A: Native Android App (Kotlin + Jetpack Compose) — Recommended

Located in `/android/`. Uses native `Sensor.TYPE_LIGHT` (zero permissions) and CameraX + `Camera2Interop` Daylight AWB lock for accurate Kelvin estimation.

### 1. Open & Build Signed AAB in Android Studio
1. Open the `/android` folder in **Android Studio Ladybug (or newer)**.
2. Update `applicationId` in `android/app/build.gradle.kts` to your unique reverse-domain package ID (e.g. `com.yourdomain.lumaroom`).
3. Go to **Build → Generate Signed App Bundle / APK → Android App Bundle (`.aab`)**.
4. Create and back up your upload keystore (Play App Signing is enabled by default in Google Play Console).

### 2. Configure Google Play Billing (One-Time Pro Unlock)
1. In **Google Play Console → Monetize → Products → In-app products**, create a one-time product:
   - **Product ID:** `lumaroom_pro_unlock`
   - **Price:** `$5.99` (or localized equivalent)
2. Enroll in Google Play's 15% service fee tier (first $1M/year).

### 3. Google Play Data Safety Form (100% Offline App)
- **Does your app collect or share any of the required user data types?** → **No**
- **Camera permission justification:** Used strictly on-device in memory to sample center-frame color temperature (Kelvin). Zero photos or videos are saved, stored, or transmitted.
- **No user accounts / no ads SDK** → Fast Play review turnaround.

### 4. Play Store Listing Copy (ASO Ready)
- **App Title (28/30 chars):** `LumaRoom: Lux & Bulb Meter`
- **Short Description (79/80 chars):** `Measure room lux & Kelvin color. Calculate exact LED lumens needed for any room.`
- **Category:** Tools or House & Home

---

## Path B: Package the PWA as a Trusted Web Activity (TWA)

The web app in this repo is configured with `vite-plugin-pwa`, offline Workbox caching, 192px/512px/maskable PNG icons, and `display: standalone`.

1. Deploy this web app to your HTTPS domain (e.g. `https://lumaroom.app`).
2. Run Google's official **Bubblewrap CLI**:
   ```bash
   npx @bubblewrap/cli init --manifest https://your-domain.com/manifest.webmanifest
   npx @bubblewrap/cli build
   ```
3. Upload the generated `.well-known/assetlinks.json` (SHA-256 fingerprint) to your domain so Android hides the browser address bar.
4. Upload `app-release-bundle.aab` to Google Play Console.
