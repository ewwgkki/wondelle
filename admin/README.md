# Wondelle admin

The content admin for Wondelle: a small password-protected web app for publishing each day's wallpaper and its text. React, Vite and Supabase, with one admin account.

## Run locally

```bash
cp .env.example .env   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

Log in with the account you added to `admin_users` (see the main [README](../README.md#1-set-up-supabase)).

## Deploy

```bash
npm run build
```

This writes a static site to `dist/`. The Supabase URL and anon key are compiled in from `.env` at build time, so the host needs no environment variables. Serve `dist/` from any static host or web server. `npm run deploy:zip` builds and packs `dist/` into `wondelle-admin-dist.zip` at the repository root, for hosts where you upload a zip.
