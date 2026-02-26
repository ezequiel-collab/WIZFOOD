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
- **Admin Panel (`/admin`):** Protected route for ADMIN role. Tabs: Nutricionistas (list/approve/reject B2B users by `adminVerified` status), Validaciones (list/approve/reject `PENDING_REVIEW` plans), Config (set `unverifiedAccessHours`). Backend: `/api/admin/*` endpoints with `requireRole("ADMIN")`.
- **Profile Management:** Users can track body composition (fat mass, muscle mass, waist, hip measurements) and cultural/regional preferences.
- **Meal Planning:** Dynamic plan generation with two modes: instant (AI, immediately active) or supervised (pending nutritionist review). Plans have statuses: DRAFT, PENDING_REVIEW, APPROVED, REJECTED. Supervised mode creates a review task for the assigned nutritionist. Includes prescribed grams system, local portion units, and country-specific ingredient aliases. **Profile completeness gate:** plan generation is blocked (400 PROFILE_INCOMPLETE) unless all required fields are set: country, sex, age, height, weight, goal, activityLevel, mealsPerDay. Frontend shows "Perfil incompleto" card with missing fields list. Goal values: LOSE_WEIGHT, MAINTAIN, GAIN_MUSCLE. Activity values: SEDENTARY, LIGHT, MODERATE, VERY_ACTIVE.
- **Recipe Management:** Recipes include detailed nutritional information (macros and 20 micronutrients), steps, preparation time, difficulty, batch cooking notes, and pathology checks. CSV import and image upload (multer, max 5MB, JPEG/PNG/WebP) functionality available for B2B users. Images stored in /public/uploads/recipes/ and served via /uploads/ static route.
- **Meal Tracking & Interaction:** An interactive meal bottom sheet allows for completion toggling, gram adjustments, feedback (like/dislike), and smart meal substitution based on user profiles and availability. Includes voice recognition for logging.
- **Progress Tracking:** Check-ins system for body evolution tracking with CRUD operations and visual charts. "Today" dashboard for B2C users shows daily meals, macro targets, water tracking, compliance, and cycle-aware tips. "Insights" page provides weekly compliance, calorie vs. target charts, and macro breakdowns.
- **Gamification:** Integrated XP and leveling system, streak tracking, and achievement badges for B2C users. B2B users can construct and assign custom challenges with various rule types.
- **B2B Professional Tools:**
    - **Client Management:** Comprehensive client profiles, plan generation, and access to client progress.
    - **Plan Templating:** Nutritionists can create, manage, and apply plan templates to clients.
    - **Coach Notes:** Workflow system for internal notes.
    - **Alerts & Triggers:** Automated risk scanning and alerts with severity levels.
    - **Plan Reviews:** B2B nutritionists can review, approve, or reject client-submitted plans via `/b2b/reviews`. Review tasks tracked in `review_tasks` table with notification badge on nav.
    - **Dashboard:** B2B dashboard with risk scoring, client compliance, and alert summaries.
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