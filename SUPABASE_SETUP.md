# Ms. Jas and John's Christmas Party — Acode, Netlify & Supabase Setup Guide

## 1. Editing in Acode (Android Tablet)
This project uses plain **HTML5, CSS3, and Vanilla ES6+ JavaScript** with relative paths (`css/`, `js/`, `assets/`). No build step is required when editing or testing via a local static server.

## 2. Demo Mode vs. Production Mode
- **Demo Mode (Default)**: Runs immediately in your browser using `localStorage` with sample party data (`Ms. Jas` and `John` as Organizers + sample Wishers) or a fresh party created via **Create Organizer Account**. Client-side storage is only for testing the UI and is **not** a production security boundary.
- **Production Mode (Supabase)**:
  1. Create a new Supabase project.
  2. Run `supabase/schema.sql` and `supabase/policies.sql` in the Supabase SQL Editor.
  3. Create a private Storage bucket named `wishlist-images` (2 MB max, `image/jpeg`, `image/png`, `image/webp`).
  4. Deploy the Edge Functions in `supabase/functions/create-organizer`, `supabase/functions/auth-login`, and `supabase/functions/run-draw` with `SUPABASE_JWT_SECRET` set.
  5. Add your public `SUPABASE_URL` and `SUPABASE_ANON_KEY` to `SUPABASE_CONFIG` in `js/supabase.js` (never place `service_role` keys in frontend files).

## 3. Static Hosting (Netlify)
Deploy the project root folder directly to Netlify over HTTPS.
