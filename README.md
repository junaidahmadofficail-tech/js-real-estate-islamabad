# JS Real Estate & Marketing — Islamabad

Static website for property listings, project enquiries, the sector map, and client sign-in.

## Run locally

Open `index.html` through a local web server (for example, `python3 -m http.server 8000`).

## Client portal

`supabase-config.js` contains the Supabase project URL and public publishable key. These are intended for browser use; never put a Supabase service-role key in this repository. The database schema and row-level access policies are in `supabase-schema.sql`.

## Deployment

GitHub Pages deploys the site from pushes to `main` using `.github/workflows/pages.yml`.
JS Real Estate &amp; Marketing website for Islamabad property listings and client enquiries
