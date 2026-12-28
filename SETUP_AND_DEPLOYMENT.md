# Pink Store EG — Deployment, Security & Custom Domains Guide

## Actual Project Configuration
Both standalone web applications and the validation API backend connect to the **same Firebase project & Firestore database**:
- **Firebase Project ID**: `gen-lang-client-0298683696`
- **Firestore Database ID**: `ai-studio-e6ce4601-2f81-4118-ad2d-e27b5c92afd3`
- **Firebase Auth Domain**: `gen-lang-client-0298683696.firebaseapp.com`
- **Hosting Target — Storefront**: `pink-store-eg-shop` (`dist-storefront/`)
- **Hosting Target — Admin**: `pink-store-eg-admin` (`dist-admin/`)
- **Backend API Service (Cloud Run)**: `pink-store-eg-api` (default region `europe-west2`)
- **Security Rules**: `firestore.rules` (already deployed; zero hardcoded admin emails, immutable one-time owner bootstrap)

## Automated Deployment (Zero Manual Env Guessing)
`npm run deploy:all` automatically:
1. Reads the real project ID and Hosting site IDs from `firebase-applet-config.json` and `.firebaserc`.
2. Creates the two separate Firebase Hosting sites if they do not exist yet and reads back their real URLs from Firebase.
3. Deploys `server.ts` as a standalone API container to Cloud Run (via `Dockerfile`) with strict allowlist-only `ALLOWED_ORIGINS` set directly from the real Hosting site URLs.
4. Reads back the real Cloud Run service URL as `VITE_API_BASE_URL` and writes `.env.production.local` (gitignored).
5. Builds `dist-storefront/` and `dist-admin/` with that real `VITE_API_BASE_URL`.
6. Deploys `hosting:storefront`, `hosting:admin`, and `firestore:rules`.
7. Verifies `/api/health` on the live backend and prints the exact live URLs plus the exact hostnames to add to Firebase Authentication → Authorized domains.

### Required One-Time Steps (Run on Your Computer)
Because this sandbox environment has no authenticated `firebase` or `gcloud` session and the Firebase Hosting API is not yet enabled, run these commands locally inside the exported project folder:

1. **Install dependencies and check CLI status**:
   ```bash
   npm install
   npm run deploy:check
   ```
2. **Sign in to Firebase and Google Cloud**:
   ```bash
   firebase login
   gcloud auth login
   gcloud config set project gen-lang-client-0298683696
   ```
3. **Enable required Google Cloud / Firebase APIs** (one-time):
   ```bash
   gcloud services enable firebasehosting.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project=gen-lang-client-0298683696
   ```
4. **Run automated deployment**:
   ```bash
   npm run deploy:all
   ```
   Optional flags:
   - `--region=<region>` (default: `europe-west2`)
   - `--service=<name>` (default: `pink-store-eg-api`)
   - `--owner-email=<your-google-email>` (optional server-side lock for initial owner claim)
   - `--custom-storefront=<https://...>` and `--custom-admin=<https://...>` (when adding custom domains later, automatically appends them to `ALLOWED_ORIGINS`)

### Final Required Console Step
After `npm run deploy:all` prints your exact live hostnames, open:
**Firebase Console → Authentication → Settings → Authorized domains → Add domain**
and add the exact two hostnames printed by the script (required for Google Sign-In on both separate apps).

## First-Time Admin Setup
1. Open the deployed Admin Dashboard URL printed by `npm run deploy:all`.
2. Sign in with **Google** using the verified email you choose as the first Store Owner (no admin email is hardcoded).
3. Click **Activate Owner & Lock Setup** — this permanently locks `/systemConfig/ownerSetup` in Firestore.
4. Open **Admin Users** to invite team members by email, assign **Owner / Admin / Employee** roles, configure 9 granular permissions, and revoke access instantly.
5. Configure shipping fees for all 27 Egyptian governorates and add real categories and products (database starts completely empty).
