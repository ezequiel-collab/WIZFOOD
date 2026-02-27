# Wizfood - Nutrition Management MVP

## Overview
Wizfood is a full-stack nutrition management application designed for both B2C (patients) and B2B (nutritionists) users. It aims to revolutionize how individuals manage their dietary health and how nutrition professionals deliver personalized care. The platform provides comprehensive tools for meal planning, progress tracking, and gamified engagement, empowering users to achieve their health goals. For nutritionists, it offers advanced client management features, plan templating, and risk assessment to streamline their practice.

## User Preferences
- Dark premium theme with soft green (#4ade80) primary, no neon glow effects
- Plus Jakarta Sans typography
- Clean card borders (bg-card border-border), no glass-morphism
- Bottom navigation (role-specific tabs)
- Large rounded borders (1rem)
- Spanish language UI

## System Architecture
The application is built as a full-stack solution. The frontend is developed with React, utilizing Vite for fast development, Wouter for routing, TanStack Query for data fetching, and styled with Tailwind CSS alongside shadcn/ui for components. The backend is an Express.js server, handling API requests and business logic. Data persistence is managed by a PostgreSQL database, accessed via the Drizzle ORM. User authentication is implemented using JWT tokens.

**Key Features and Implementations:**
- **User Management:** Supports B2C, B2B, and ADMIN roles with JWT authentication (register, login, password reset). Auth middleware reads the real role from the database on each request (not from JWT payload alone). B2C users require staff verification within a configurable trial period (default 24h). Unverified B2C users see a countdown banner; expired users see a blocked screen until verified by B2B staff. B2B users require admin verification (`adminVerified`); unverified B2B users see a "pending approval" gate screen. ADMIN users access `/admin` panel (seeded: admin@wizfood.app).
- **Admin Panel (`/admin`):** Protected route for ADMIN role. Tabs: Nutricionistas (list/approve/reject B2B users by `adminVerified` status, reset passwords), Clientes (search B2C by email/name with debounce, verify/revoke staffVerified, assign nutritionist from verified B2B dropdown, reset password), Altas (approve/reject organic registrations), Validaciones (list/approve/reject `PENDING_REVIEW` plans), Config (branding logo upload, `unverifiedAccessHours`, repair plans). Backend: `/api/admin/*` endpoints with `requireRole("ADMIN")`. Client endpoints: `GET /api/admin/clients/search?q=`, `PATCH /api/admin/clients/:id/assign`, `POST /api/admin/clients/:id/verify`, `POST /api/admin/clients/:id/revoke`, `GET /api/admin/b2b-list`.
- **Global Branding:** ADMIN can upload a custom SVG logo (max 256 KB) that replaces the default "W" icon across the entire app (login, navbar, admin header). Stored via `app_config` key-value (`wizfoodLogoUrl`, `wizfoodLogoUpdatedAt`). SVG sanitized (strips scripts, event handlers, use/animate/set/style elements, external hrefs). Endpoints: `GET /api/branding` (public), `GET /api/admin/branding`, `PUT /api/admin/branding` (upload), `POST /api/admin/branding/reset`. Frontend: `useBranding` hook with 5-min TTL cache, `WizfoodLogo` component. Priority rule: invite pages with nutritionist logo show that logo instead of global branding.
- **Profile Management:** Users can track body composition (fat mass, muscle mass, waist, hip measurements) and cultural/regional preferences.
- **Meal Planning:** Dynamic plan generation with two modes: instant (AI, immediately active) or supervised (pending nutritionist review). Plans have statuses: DRAFT, PENDING_REVIEW, APPROVED, REJECTED. Supervised mode creates a review task for the assigned nutritionist. Includes prescribed grams system, local portion units, and country-specific ingredient aliases. **Profile completeness gate:** plan generation is blocked (400 PROFILE_INCOMPLETE) unless all required fields are set: country, sex, age, height, weight, goal, activityLevel, mealsPerDay. Frontend shows "Perfil incompleto" card with missing fields list. Goal values: LOSE_WEIGHT, MAINTAIN, GAIN_MUSCLE. Activity values: SEDENTARY, LIGHT, MODERATE, ACTIVE, VERY_ACTIVE.
- **TDEE + Macros Engine (`server/tdee-engine.ts`):** Deterministic target calculation: BMR via Mifflin-St Jeor (or bmrMeasured if provided), TDEE = BMR × activity factor (1.2/1.35/1.55/1.75), targetKcal = TDEE × goal multiplier (0.85 fat_loss, 1.0 maintain, 1.08 muscle_gain, 0.92 recomp). Macros: protein anchored to body weight (1.8 g/kg maintain/gain, 2.0 g/kg deficit) or lean mass (2.2 g/kg LBM if available via leanMassKg or derived from bodyFatPercent). Fat minimum 0.7 g/kg. Carbs from remainder. Low-calorie guard logic prevents macro sum exceeding target. Tolerances: kcal ±7%, protein ±10%, carbs ±15%, fat ±15%. Persisted in both `profiles` (computedBmr, computedTdee, lastTargetKcal, lastMacros) and `plans` (targetKcal, targetProteinG, targetCarbsG, targetFatG, tolerance fields). Endpoint: `GET /api/profile/targets` for on-demand recalculation.
- **Recipe Management:** Recipes include detailed nutritional information (macros and 20 micronutrients), steps, preparation time, difficulty, batch cooking notes, and pathology checks. CSV import and image upload (multer, max 5MB, JPEG/PNG/WebP) functionality available for B2B users. Images stored in /public/uploads/recipes/ and served via /uploads/ static route.
- **Meal Tracking & Interaction:** An interactive meal bottom sheet allows for completion toggling, gram adjustments, feedback (like/dislike), and smart meal substitution based on user profiles and availability. Includes voice recognition for logging. Ratio-based adherence: consumedMacros = prescribedMacros × (gramsConsumed / prescribedGrams), capped 0..2. If completed without grams, ratio=1. Weekly adherence (kcal %, protein %) computed over 7 days and shown in today dashboard compliance section.
- **Progress Tracking:** Check-ins system for body evolution tracking with CRUD operations and visual charts. "Today" dashboard for B2C users shows daily meals, macro targets, water tracking, compliance, and cycle-aware tips. "Insights" page provides weekly compliance, calorie vs. target charts, and macro breakdowns.
- **Gamification:** Integrated XP and leveling system, streak tracking, and achievement badges for B2C users. B2B users can construct and assign custom challenges with various rule types.
- **B2B Professional Tools:**
    - **Client Management:** Comprehensive client profiles, plan generation, and access to client progress.
    - **Plan Templating:** Nutritionists can create, manage, and apply plan templates to clients.
    - **Coach Notes:** Workflow system for internal notes.
    - **Alerts & Triggers:** Automated risk scanning and alerts with severity levels.
    - **Plan Reviews:** B2B nutritionists can review, approve, or reject client-submitted plans via `/b2b/reviews`. Review tasks tracked in `review_tasks` table with notification badge on nav.
    - **Target Control & Adjustments:** B2B nutritionists can view client targets (kcal/macros/tolerances), weekly adherence, weight trends, and adjustment history. "Ajustar target" modal allows editing kcal/macros with mandatory reason (audit trail via `plan_adjustments` table with coach attribution). "Simplificar plan" reduces recipe variety for better adherence. Endpoints: `GET /api/b2b/clients/:id/targets`, `POST /api/b2b/clients/:id/adjust-target`, `POST /api/b2b/clients/:id/simplify-plan`.
    - **Dashboard:** B2B dashboard with risk scoring, client compliance, and alert summaries. Shows nutritionist logo if set.
    - **Logo Upload:** B2B users can upload an SVG logo (max 256 KB) via profile page. SVG is sanitized (strips scripts, event handlers, foreign objects, external hrefs). Stored in `/public/uploads/logos/`, served via `/uploads/logos/`. Endpoints: `POST /api/uploads/logo` (upload), `DELETE /api/uploads/logo` (remove). Logo shown in: B2B dashboard header, auth invite validation card, B2B profile page. `logoUrl` field on `users` table.
- **Weekly Check-ins & Auto-Adjust:** B2C users submit weekly check-ins (weight entries with avg, hunger 1-5, energy 1-5, notes). Auto-adjust engine evaluates: adherence <60% → simplify (no kcal change); hunger≥4 & energy≤2 → redistribute macros; adherence≥80% + weight stagnation for 2 weeks → reduce 150 kcal. Tables: `weekly_checkins`, `plan_adjustments`. Endpoints: `GET/POST /api/weekly-checkins`, `GET /api/b2b/clients/:id/weekly-checkins`. Engine: `server/auto-adjust.ts`.
- **Shopping List:** Auto-generated from the active plan (APPROVED > DRAFT, most recent). Aggregates ingredients across all meals for the full week, normalizes by canonical name, applies country-specific aliases for display, groups by food category (Proteínas Magras, Carbohidratos Complejos, Verduras Fibrosas, Grasas Saludables, Lácteos, Frutas). Shows totalWeekQty and remainingQty (deducting consumed meals proportionally by gramsConsumed/prescribedGrams ratio). Friendly unit conversion (g→kg, ml→L). Shows plan name/date, days covered, progress bar, consumption %, and copy-to-clipboard. Checked state persisted per plan+user in `shopping_list_items` table. Weekly reminder banner when plan age ≥7 days (in both shopping list and today dashboard). Endpoints: `GET /api/shopping-list` (auto-resolves active plan, returns 404 NO_ACTIVE_PLAN if none), `PUT /api/shopping-list/toggle`. Legacy plan-specific endpoints still available at `/api/plans/:planId/shopping-list`. Frontend: `client/src/pages/shopping-list.tsx`, route `/shopping-list`.
- **Daily Plan Limit:** First day users: max 2 plans (DAILY_PLAN_LIMIT). After first day: max 1 plan per rolling 7 days (WEEKLY_PLAN_LIMIT). Backend returns 429 with errorCode; frontend shows toast. Plan names include incremental number and timestamp: "Plan #N - DD/MM/YYYY HH:mm".
- **Single Active Plan Invariant:** Per user, max 1 plan with status APPROVED/PUBLISHED. `updatePlanStatus()` auto-deactivates (→ DRAFT) previous active plans when approving/publishing a new one. Admin repair endpoint `POST /api/admin/repair-plans` fixes historical duplicates. Plans page shows green "Activo" badge on the single active plan.
- **Settings:** User-configurable settings for meal schedules, water goals, and reminders.
- **Away-from-home Mode:** Context registration (restaurant, work, social, travel) for meals with country-specific meal catalogs and restriction filtering.
- **Fridge Scan (AI Vision):** B2C users can photograph their fridge contents; GPT-4o vision detects ingredients with confidence scores and category hints. A 4-step UI flow (capture → ingredient review → meal preferences → recipe recommendations) lets users pick detected ingredients, choose meal slot and cooking time, then receive scored recipe recommendations from the existing library. If fewer than 3 matches exist, an AI-generated recipe is created as a fallback. Rate limited to 10 scans/day/user.
  - Backend: `server/fridge-vision.ts` (analyzeIngredients), endpoints `POST /api/vision/fridge` and `POST /api/recipes/recommend-from-fridge` in `server/routes.ts`
  - Frontend: `client/src/pages/fridge-scan.tsx`, accessible from today.tsx via "Escanear refrigerador" button

## External Dependencies
- PostgreSQL (Database)
- Drizzle ORM (Type-safe ORM for PostgreSQL)
- React (Frontend Library)
- Vite (Frontend Build Tool)
- Wouter (Frontend Routing)
- TanStack Query (Data Fetching)
- Tailwind CSS (Styling)
- shadcn/ui (UI Components)
- Express.js (Backend Framework)
- JWT (JSON Web Tokens for Authentication)
- papaparse (CSV parsing for recipe import)
- multer (File upload middleware for recipe images)
- Recharts (Charting library for progress visualization)