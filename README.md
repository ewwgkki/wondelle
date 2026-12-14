<p align="center">
  <img src="mobile/assets/images/icon.png" alt="Wondelle logo" width="112">
</p>

<h1 align="center">Wondelle</h1>

<p align="center">
  <b>One wallpaper. A few quiet words. Every day.</b>
</p>

<p align="center">
  A quiet daily ritual for your phone: each day brings one hand-picked wallpaper and a few quiet words to go with it. No endless feed, no search box, just today's little wonder.
</p>

<p align="center">
  Available for Android. iOS is on the way.
</p>

<p align="center">
  <a href="https://play.google.com/store/apps/details?id=com.wondelle.app"><b>Get it on Google Play</b></a>
  ·
  <a href="https://github.com/ewwgkki/wondelle/releases">All releases</a>
  ·
  <a href="https://elsiemi.com/#wondelle">Website</a>
  ·
  <a href="https://elsiemi.com/wondelle/gallery/">Web gallery</a>
  ·
  <a href="https://github.com/sponsors/ewwgkki">Sponsor me ♥</a>
</p>

<p align="center">
  <img alt="Android" src="https://img.shields.io/badge/Android-Google%20Play-3d8b5a">
  <img alt="Built with Expo" src="https://img.shields.io/badge/Expo-SDK%2057-555555">
  <img alt="Backend Supabase" src="https://img.shields.io/badge/backend-Supabase-2f6f9f">
  <img alt="License GPL-3.0-or-later" src="https://img.shields.io/badge/license-GPL--3.0--or--later-4c8b6b">
  <a href="https://github.com/sponsors/ewwgkki"><img alt="Sponsor me on GitHub" src="https://img.shields.io/badge/sponsor-%E2%99%A5-c46b6b?logo=githubsponsors&logoColor=white"></a>
</p>

---

> **What's in this repository:** the software only, meaning the Android/iOS app, the content admin and the database setup. The wallpapers, their texts and the Elsie & Mi artwork live on the server and are not part of this repository. See [Content and artwork](#content-and-artwork).

## Why Wondelle

- **One thing a day, done well.** Wondelle is not a wallpaper search engine. Every day has its own featured piece, chosen and paired with its words by hand.
- **Words to linger on.** Each wallpaper comes with a short text in Chinese and English, shown beside the picture rather than printed on it, so the wallpaper stays clean.
- **Made for phone screens.** Every wallpaper is a tall portrait image with room at the top for the status bar.
- **No account needed to start.** Open the app and today's wallpaper is there. Create an account only if you want your favorites and unlocks to follow you to another phone.
- **Every past day on the web.** The [Wondelle Gallery](https://elsiemi.com/wondelle/gallery/) on elsiemi.com lets you browse past days in English, Chinese or French, so you can look around without installing the app.
- **Shares that look good.** Share a wallpaper as a poster with its title, the first line of its text and a handwritten date.

## Features

**Today**

- Today's wallpaper and its text, full screen. Some days come as a set of several images; swipe through them.
- Save the wallpaper to your photos in one tap.
- Share it as a poster, with the text copied for apps that only send the picture.

**Journal and Collections**

- **Journal** (往日) lists every past day, so you can catch up on anything you missed.
- **Collections** (拾藏) keeps the wallpapers you saved.

**Accounts and unlocks**

- Optional email account with sign up, log in, password reset and account deletion inside the app.
- Downloads come in a sharp compressed version for free. Original-quality files can be unlocked, 30 at a time or all of them for good, through Google Play. Any purchase also removes ads.
- Purchases are checked on the server by a Supabase Edge Function against the Google Play Developer API before anything unlocks.

**Look and feel**

- Light and dark modes that follow your system.
- English and Simplified Chinese.
- A contact form in **About** for feedback and bug reports.

**Content admin**

- A small password-protected web app for publishing: upload an image, write the title and text in both languages, pick a category and a date.
- Drag to reorder the schedule, multi-image sets per day, a publish checklist, adjustable JPEG quality for display and preview copies, and a mark editor for placing the signature.
- Stats, registered users, internal testers and messages from the in-app contact form.

## Privacy

- The app talks to its own Supabase backend to load wallpapers and their texts, and to keep your favorites, downloads and unlocks. An anonymous session is created on first launch so this works without an account.
- If you create an account, your email address is stored by Supabase Auth. Deleting your account in the app removes it with all of its data.
- Purchases go through Google Play. The app sends the purchase token to the backend to verify it.
- Free users see a banner ad from Google AdMob. Anyone who has bought an unlock never sees ads.
- The full privacy policy is at [ewwgkki/wondelle-legal](https://github.com/ewwgkki/wondelle-legal).

## Support Wondelle

Wondelle is made by one person. If it brightens your phone every morning and you'd like to help me keep it going, you can [sponsor me on GitHub](https://github.com/sponsors/ewwgkki). Thank you.

---

## Build from source

The repository has three parts:

| Folder | What it is |
| --- | --- |
| `mobile/` | The app, built with React Native, Expo SDK 57 and Expo Router. |
| `admin/` | The content admin, built with React, Vite and TypeScript. |
| `supabase/` | Database tables, row-level security policies and the `verify-purchase` Edge Function. |

You need Node.js 20 or later and a [Supabase](https://supabase.com/) project of your own. The app does not ship with any content, so your build starts empty until you publish wallpapers through the admin.

### 1. Set up Supabase

1. Create a Supabase project. Under **Authentication**, turn on email sign-in and anonymous sign-ins, then add the user you will log in to the admin with (**Authentication > Users > Add user**).
2. Create a public storage bucket named `wallpapers`.
3. In `supabase/admin_users.sql`, replace `REPLACE_WITH_YOUR_ADMIN_LOGIN_EMAIL` with that user's email.
4. Open **SQL Editor** and run the files in `supabase/` in this order:

   ```text
   schema.sql
   admin_policies.sql
   account_system.sql
   app_releases.sql
   compressed_url.sql
   admin_users.sql
   restrict_wallpaper_writes_to_admin.sql
   reorder_wallpaper.sql
   registered_user_count.sql
   restrict_app_releases_to_admin.sql
   add_favorites_and_retention_stats.sql
   add_purchase_entitlements.sql
   add_preview_url.sql
   add_contact_messages.sql
   add_delete_account.sql
   add_compression_settings.sql
   admin_user_lists.sql
   internal_testers.sql
   admin_internal_testers.sql
   multi_wallpaper_per_day.sql
   wallpaper_series.sql
   likes_and_shares.sql
   ```

5. Only if you sell unlocks: deploy the Edge Function and give it its secrets.

   ```bash
   supabase functions deploy verify-purchase
   supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON="$(cat service-account.json)" ANDROID_PACKAGE_NAME=com.example.yourapp
   ```

### 2. Run the app

```bash
cd mobile
cp .env.example .env      # fill in your Supabase URL and anon (publishable) key
npm install
npx expo start
```

The app uses native modules (in-app purchases, ads, sharing), so it needs a development build instead of Expo Go: `npx expo run:android`, or `eas build --profile development`.

Before you publish your own build, change these to your own values:

- `android.package` and `extra.eas.projectId` in `mobile/app.json`.
- The AdMob app ID in `mobile/app.json` and `BANNER_AD_UNIT_ID` in `mobile/src/lib/ads.ts`. Use Google's test IDs while developing.
- The product IDs in `mobile/src/lib/iap.ts` and `PLAY_STORE_URL` in `mobile/src/lib/share.ts`.

### 3. Run the admin

```bash
cd admin
cp .env.example .env      # same Supabase URL and anon key
npm install
npm run dev
```

`npm run build` puts a static site in `admin/dist/` that you can host anywhere.

## Content and artwork

Wondelle is made by [Elsie & Mi](https://elsiemi.com/), a one-person studio. The wallpapers, their texts, the Elsie & Mi signature, seal and lettering, and the app icon are not covered by the GPL. They are © Elsie & Mi, all rights reserved. The images in `mobile/assets/` and `admin/public/` are included only so the project builds; please replace them with your own if you publish a build of your own.

## License

The source code is GPL-3.0-or-later. See [LICENSE](LICENSE).

Parts of `mobile/` started from the Expo app template, under the MIT License. See [third-party notices](THIRD-PARTY-NOTICES.md).
