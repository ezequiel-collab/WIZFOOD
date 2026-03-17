# Wizfood - Nutrition Management MVP

## Overview
Wizfood is a full-stack nutrition management application for B2C (patients) and B2B (nutritionists) users. It provides tools for meal planning, progress tracking, and gamified engagement for individuals. For nutrition professionals, it offers client management, plan templating, and risk assessment features. The platform aims to revolutionize dietary health management and personalized nutrition care.

## User Preferences
- Dark premium theme with brand green (#5ACB99) primary, no neon glow effects
- Inter typography (Google Fonts)
- Design system: background #101614, secondary #16221E, elevated #1B2C26, surface #1F352E, surface-hover #28473D
- Brand: primary #5ACB99, hover #45B887, pressed #349E73, accent #1FA56E, accent-soft #2BBF83
- Text hierarchy: main #F2F5F4, primary #DDE5E2, secondary #A8B5B0, tertiary #7F8F89, disabled #5C6B66
- Focus/ring: #7FE0B6, border/divider: #0E2019
- Clean card borders (bg-card border-border), no glass-morphism
- Bottom navigation for B2C patients (mobile-first, max-w-md)
- Desktop sidebar for B2B/admin (visible lg+, hidden mobile; bottom nav shown on mobile only)
- B2B/admin layout: full-width with sidebar (w-56), responsive grid layouts for clients (1/2/3 cols), recipes (1/2/3 cols), ingredients (1/2/3 cols), dashboard KPIs (2/4 cols)
- Large rounded borders (0.875rem)
- Spanish language UI

## System Architecture
The application is a full-stack solution. The frontend uses React with Vite, Wouter for routing, TanStack Query for data fetching, and styled with Tailwind CSS and shadcn/ui. The backend is an Express.js server interacting with a PostgreSQL database via Drizzle ORM. User authentication uses JWT tokens. The application is also designed as a Progressive Web App (PWA).

**Key Architectural and Feature Specifications:**
- **User Management:** Supports B2C, B2B, and ADMIN roles with robust JWT authentication, including password change invalidation and role-based access control. Unverified B2C and B2B users have gated access until approval.
- **Admin Panel:** Provides ADMIN users with comprehensive tools for managing users, approving/rejecting B2B accounts, assigning nutritionists, configuring global branding, admin control features (disable users, manage feature flags, toggle recipe active state), and an Ingredients Audit tool for detecting duplicates, renaming ingredients across recipes, and viewing per-ingredient recipe references with country filtering.
- **Global Branding:** Allows ADMINs to upload a custom SVG logo for the entire application. B2C users with an assigned nutritionist will see their nutritionist's logo.
- **Profile Management:** Users can track body composition and specify cultural/regional dietary preferences. A complete profile is required for meal plan generation.
- **Meal Planning:** Supports dynamic plan generation in instant (AI) or supervised (nutritionist review) modes. Plans have statuses (DRAFT, PENDING_REVIEW, APPROVED, REJECTED). Includes TDEE and macro calculation engine with tolerance levels, prescribed grams, local units, and country-specific ingredient aliases. Macro types: KETO, LOW_CARB, BALANCED, HIGH_CARB, HIGH_PROTEIN, HIGH_FAT, HIGH_FIBER, MEDITERRANEAN, VEGETARIAN, VEGAN (centralized in `shared/schema.ts` as `MACRO_TYPES`, `MACRO_TYPE_LABELS`, `getMacroTypeLabel()`).
- **Recipe Management:** Recipes include nutritional info, steps, and can be imported (CSV) or have images uploaded. Features an ownership model where B2B users manage their recipes and can duplicate global (admin-created) recipes. ADMIN can clone any recipe to a different country via a dialog with country picker and optional image copy. ADMIN can export all recipes to CSV (V2 format) as backup via `GET /api/recipes/export-csv?country=ALL&owner=ALL`.
- **Meal Tracking & Interaction:** Interactive interface for meal completion, gram adjustments, feedback, and smart meal substitution. Tracks meal adherence.
- **Progress Tracking:** Check-ins for body evolution with visual charts, a "Today" dashboard for daily meals, macro targets, and water tracking, and an "Insights" page for weekly compliance and progress. Both `/api/today` and `/api/insights` use the plan's stored targets (`targetKcal`, `targetProteinG`, `targetCarbsG`, `targetFatG`) as the single source of truth for daily goals, falling back to live TDEE computation only if the plan lacks stored targets. `avgKcalDeviation` and `weeklyAdherence` only aggregate over elapsed days (up to current day of the week) to avoid misleading averages from future zero-data days.
- **Gamification:** XP, leveling, streak tracking, and achievement badges for B2C users. B2B users can assign custom challenges.
- **B2B Professional Tools:**
    - **Client Management:** Comprehensive client profiles and plan management. Batch import of clients via CSV or Excel (XLS/XLSX) with columns nombre, apellido, email. Features preview table, duplicate detection by email, auto-invitation with email fallback, and summary (created/duplicates/errors/emails sent). Client list shows "Perfil pendiente" badge and filter for incomplete profiles. Uses `xlsx` library for Excel parsing in the browser.
    - **Plan Templating:** Create and apply meal plan templates.
    - **Coach Notes & Alerts:** Internal workflow for notes and automated risk assessment.
    - **Plan Reviews:** B2B nutritionists review and approve client plans.
    - **Target Control & Adjustments:** Nutritionists can view and adjust client targets with audit trails and simplify plans.
    - **Dashboard:** B2B-specific dashboard with risk scoring and compliance summaries.
    - **Logo Upload:** B2B users can upload their own logo, which appears in their dashboard and client-facing elements.
- **Nutritionist Feature Flags:** ADMINs can configure per-nutritionist feature flags and limits via `nutritionistFeatureFlags` table. Boolean flags: templates, planFromText, planFromVoice, planFromImage, mealPhoto, fridgeScan, csvImport, analytics, customLogo, draftReview. Numeric limits: maxClients, maxRecipes, maxTemplates, maxPlansPerWeek, maxMealPhotosPerPatientPerDay. Presets: STARTER (30 clients, basic), PRO (100 clients, advanced), ENTERPRISE (unlimited, full), BETA (internal-only, experimental). B2B UI conditionally hides features based on flags from `/api/me`.
- **Access Tracking & Reports:** Every login records a `login_logs` entry and updates `lastLoginAt` on the user. B2B nutritionists see an "Accesos" tab in Reportes (`/reports`) showing clients with logins in 30 days and last access. ADMIN sees an "Accesos" tab in the admin panel with all users, filterable by role (B2C/B2B/ADMIN), sortable by last access or login count. KPIs: total users, active (30d), inactive, activity rate. Graceful empty state for users without history. Table: `login_logs` (userId, loggedAt). API: `GET /api/b2b/access-report`, `GET /api/admin/access-report`.
- **Disable Users:** ADMIN (and B2B for their patients) can disable/enable users. Disabled users get 403 with `ACCOUNT_DISABLED` code on login and all authenticated requests. Fields: `disabled`, `disabledAt`, `disabledReason` on users table. UI shows disabled badge and reason.
- **Disable Recipes:** ADMIN can toggle `active` on recipes. Inactive recipes are excluded from plan generation (filtered in `getRecipesForPatient`). Library tab shows inactive badge and filter.
- **Plan Recommendations:** B2B nutritionists can add general recommendations text to client plans. `recommendations` field on plans table. Templates: `RECOMMENDATION_TEMPLATES` in schema. Patient sees recommendations in Today dashboard and plan-detail page.
- **Weekly Check-ins & Auto-Adjust:** B2C users submit weekly check-ins, which trigger an auto-adjustment engine to modify plans based on adherence, hunger, energy, and weight trends.
- **Shopping List:** Auto-generated from the active plan, aggregating ingredients, normalizing units, and grouping by food category. Tracks consumed items and provides reminders.
- **Daily/Weekly Plan Limits:** Enforces limits on new plan generation to prevent overuse.
- **Single Active Plan Invariant:** Ensures only one plan is active (APPROVED/PUBLISHED) per user at any time.
- **Meal Photo Check-in:** B2C users can photograph meals (in-plan or out-of-plan) for AI-powered meal type detection and approximate calorie/macro estimation. Photos are saved with metadata (mealType, estimatedCalories, calorieTier, macros, detectedItems, inPlan flag). Users can edit AI suggestions before saving. B2B nutritionists see client meal photos in the client detail panel. Values are clearly labeled as estimates. Table: `photo_meal_logs`. AI: `server/meal-vision.ts` using GPT-4o vision. Frontend: `client/src/pages/meal-photo.tsx`. Rate limit: 10 per day. Photos stored in `public/uploads/meal-photos/`.
- **Fridge Scan (AI Vision):** Allows B2C users to photograph fridge contents for AI-powered ingredient detection and recipe recommendations, including AI-generated recipes as a fallback.
- **Plan from Text/Voice/Image (B2B):** Nutritionists can create meal plans by pasting text, dictating via Web Speech API, or scanning an image (local OCR via tesseract.js). The text is parsed to detect days and meal types, matched against the recipe library using PostgreSQL pg_trgm trigram similarity (+ word-overlap fallback), with automatic suggestions for unmatched items (score>=0.75 auto-resolve, 0.60-0.74 suggest with low-confidence label, <0.60 manual search). UI shows accept/replace buttons for suggestions. Analytics: recipe_suggested, suggestion_accepted, suggestion_replaced. Recipes store `nameNormalized` (accent-free lowercase) with GIN trigram index (`gin_trgm_ops`) for fast fuzzy search; if `pg_trgm` is unavailable in the environment, falls back to btree index + ILIKE matching. Plans can be saved as draft or published.
- **Recipe Images:** Recipes have an `image` field (text, nullable). Upload uses Replit Object Storage (persistent across deploys) via a two-step presigned URL flow: `POST /api/uploads/recipe-image` returns `{uploadURL, objectPath}`, then the client PUTs the file directly to GCS. The stored `objectPath` (e.g. `/objects/uploads/<uuid>`) is saved in the recipe record and served via `GET /objects/:path1/:path2` proxy route. Legacy `/uploads/recipes/` paths from before migration may still exist in DB — they resolve to local disk (ephemeral) and show placeholder on error. All recipe image display uses state-driven `onError` fallback (no broken image glyphs — shows placeholder icon instead). `updateRecipe` preserves existing image when not explicitly changed. SW cache (v6) excludes `/api/`, `/uploads/`, and `/objects/` paths. Object storage integration: `server/replit_integrations/object_storage/`.
- **Email (SMTP):** Real email sending via nodemailer SMTP. Configured by `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` secrets. Falls back to Resend (`RESEND_API_KEY`) if SMTP is unavailable, then to manual link sharing if both fail. SMTP connection verified on startup. Admin endpoints: `GET /api/admin/smtp/status`, `POST /api/admin/smtp/test`. All invitation, onboarding, batch import, and password reset flows use the same `sendEmail()` function in `server/email.ts`. TLS with `rejectUnauthorized: false` for shared hosting compatibility.
- **PWA (Progressive Web App):** Provides an installable app experience with service worker caching strategies for offline support and performance. SW cache version: `wizfood-v9`. Strategy: network-first (falls back to cache only when offline).
- **Observability MVP:**
    - **Sentry** (error tracking): Controlled by `SENTRY_DSN` (backend) and `VITE_SENTRY_DSN` (frontend). Captures unhandled errors, rejected promises, and ErrorBoundary crashes. Backend middleware attaches requestId and anonymized userId.
    - **Google Analytics 4** (product analytics): Controlled by `VITE_GA_MEASUREMENT_ID`. Tracks page views + events: login/logout, signup, profile_saved, plan_generate, recipe_import, meal_completed, meal_photo_saved, fridge_scan_completed, shopping_list_copied, voice_transcribe, plan_from_text/image, client_invited, batch_import_clients, template CRUD, admin approve/disable/enable, b2b plan review. Sensitive data (email, name, token) excluded from event properties.
    - **Structured logging**: JSON-formatted in-memory log buffer (500 entries) with requestId, timing, status, userId. Admin logs viewer at Admin Panel > Logs tab. API: `GET /api/admin/logs?level=error&limit=200`.
    - All observability is opt-in: if env vars are not set, nothing initializes.

## External Dependencies
- PostgreSQL (Database)
- Drizzle ORM
- React
- Vite
- Wouter
- TanStack Query
- Tailwind CSS
- shadcn/ui
- Express.js
- JWT
- papaparse
- multer
- Recharts
- tesseract.js
- @sentry/node, @sentry/react (optional, controlled by env vars)
- Google Analytics 4 / gtag.js (optional, controlled by VITE_GA_MEASUREMENT_ID)
- @google-cloud/storage (Replit Object Storage for persistent file uploads)