# Wizfood - Nutrition Management MVP

## Overview
Full-stack nutrition management app with React frontend and Node/Express backend using PostgreSQL + Drizzle ORM. Supports B2C (patients) and B2B (nutritionists) user roles with JWT authentication.

## Recent Changes
- 2026-02-21: Full-stack conversion from frontend-only prototype
- 2026-02-21: Added PostgreSQL database with Drizzle schema (users, profiles, foodGroups, conditions, recipes with M2M relations, plans, planVersions)
- 2026-02-21: Implemented JWT auth (register/login/me endpoints)
- 2026-02-21: Seed data: 6 food groups, 5 conditions, 17 recipes
- 2026-02-21: Integrated all frontend pages with real API calls
- 2026-02-21: Added password reset flow (forgot/reset password with token, rate limiting, MVP shows link on screen)
- 2026-02-21: Added menstrual cycle phase card on B2C Dashboard (cycle day, phase, days remaining, nutritional tips)
- 2026-02-21: Added micronutrients system (JSONB in recipes: fiber, iron, calcium, vitD, vitB12, zinc, magnesium, potassium, sodium, omega3) with form fields and seed data
- 2026-02-21: Added body composition tracking (fatMassKg, muscleMassKg, waistCm, hipCm) in profiles and profile UIs
- 2026-02-21: Created check-ins system for body evolution tracking (full CRUD, B2C + B2B endpoints, user-scoped authorization)
- 2026-02-21: Added check-ins page with form, list, edit/delete, and Recharts line charts (peso/composición/medidas views)
- 2026-02-21: Added daily micronutrient totals in plan detail pages (collapsible per-day summaries)
- 2026-02-21: Added meal bottom sheet (Wizfit-style): tap meal → bottom sheet with recipe photo, completion toggle, grams stepper, like/dislike feedback, meal substitution with smart alternatives
- 2026-02-21: Added shopping list feature: aggregated ingredients from plan meals, checkbox persistence, copy-to-clipboard, substitution-aware, generic fallback for recipes without ingredients
- 2026-02-21: Added "Today" home screen for B2C: daily meals checklist, macros vs targets, water tracking with visual glasses, compliance scoring, streak counter, cycle-aware tips, reminder banners
- 2026-02-21: Added Insights/Progress page: weekly compliance %, daily completion bar chart, calorie vs target chart, macro breakdown, streak, caloric deviation
- 2026-02-21: Added user settings system (meal schedule, water goal, reminders toggle) with dedicated settings page
- 2026-02-21: Added water tracking per day with visual glass counter
- 2026-02-21: Added away-from-home mode in meal bottom sheet with context registration (restaurant/trabajo/social/viaje)
- 2026-02-21: Added contextual nutrition tips in meal bottom sheet (rotates per meal/day)
- 2026-02-21: Enhanced profile-aware meal substitution (respects gluten-free, lactose-free, no fish/seafood, condition contraindications)
- 2026-02-21: Updated routing: B2C home → Today page, B2B home → Dashboard; added /insights, /settings routes
- 2026-02-21: Updated B2C bottom nav: Hoy | Progreso | Planes | Evolución | Perfil
- 2026-02-21: Added B2B PRO features: plan templates (CRUD + apply to clients), coach notes/workflow system, automated alerts/triggers with risk scanning, client progress reports
- 2026-02-21: New DB tables: planTemplates, coachNotes, alerts (with severity levels, types, resolution tracking)
- 2026-02-21: Enhanced B2B dashboard with risk scoring (LOW/MEDIUM/HIGH), client compliance tracking, alert summaries
- 2026-02-21: Updated B2B bottom nav: Panel | Clientes | Recetas | Más (Plantillas/Alertas/Reportes/Ajustes) | Perfil
- 2026-02-22: Restored Recetas in B2B nav with "Más" overflow menu; added avatar menu shortcuts (Administrar recetas, Ajustes)
- 2026-02-22: Recipes page defaults country filter to user's profile country
- 2026-02-22: Added ingredient availability system (common/medium/rare per RecipeIngredient) with recipe form fields and list badges
- 2026-02-22: Added local portion units (taza, cucharada, etc.) with gram conversions in meal bottom sheet
- 2026-02-22: Added country-specific away-from-home meal catalog (AR, PY, UY, CL, BR, PE, CO, GLOBAL) with restriction filtering
- 2026-02-22: Plan generation blocked without country set (B2C + B2B) with CTA to profile
- 2026-02-22: Alternatives scoring factors ingredient availability (rare penalized, common boosted)
- 2026-02-22: Added cultural/regional preferences to profile (noPork, noRedMeat, noLegumes, mate, spicy, kosherRequired)
- 2026-02-22: Extended recipe tags with pork, redMeat, legumes, spicy, hasMate, isKosher
- 2026-02-22: Plan generation, alternatives, and away-from-home now respect cultural prefs + kosher
- 2026-02-22: Alternatives show discardReason with explicability ("Descartada por: No carne roja")
- 2026-02-22: Recipe cards show cultural tag badges (cerdo, carne roja, legumbres, picante, kosher)
- 2026-02-22: Seed recipes tagged with isKosher, redMeat, legumes based on ingredients
- 2026-02-25: Added prescribed grams system:
  - PlanMealData.prescribedGrams computed at plan generation (targetCalPerMeal / recipe.calories * servingGrams, clamped 50-800g)
  - scaleNutrition(recipe, grams) and computeDelta(prescribed, consumed) shared helpers in schema.ts
  - Recipes extended with servingGrams (default 100), nutriSource, dataComplete columns
  - Recipe forms (new + edit): servingGrams field, nutriSource field, auto-computed dataComplete checkbox, macro validation
  - Meal bottom sheet: shows "Porción prescrita: XXXg", scaled macros, delta indicator (green/yellow/red)
  - Today page meal cards: show prescribedGrams and delta vs consumed
  - Plan detail + Coach plan detail: prescribedGrams per meal with scaled macros
  - /api/today and /api/insights endpoints: use scaleNutrition for accurate consumed totals
  - Micronutrient day totals scaled by prescribedGrams in plan detail
- 2026-02-25: Added ingredient display & country aliases:
  - INGREDIENT_ALIASES dictionary for AR, MX, UY, CL, BR, PE, CO with 15-20 entries each
  - getIngredientName(canonical, country) helper with case-preserving fallback
  - Meal bottom sheet: shows ingredient list with country-aliased names, scaled quantities by prescribedGrams
  - Old plans without prescribedGrams: amber warning banner + CTA "Generar plan nuevo" on today, plan-detail, coach-plan-detail
  - Missing ingredients/nutrition: "Sin datos" warnings with AlertCircle icons
  - dataComplete=false badge: "⚠ Datos nutricionales estimados"
  - Ingredient count badges on meal cards (plan-detail, today, coach-plan-detail)
  - userCountry passed to MealBottomSheet from all parent pages
- 2026-02-25: Voice recognition for meal logging:
  - useSpeechRecognition hook with country-specific locales (es-MX, es-AR, pt-BR, etc.)
  - parseVoiceCommand: grams, complete/uncomplete, like/dislike, away, substitute
  - Dual-buffer (final + interim) transcript processing prevents false "no se detectó voz" errors
  - Mic button in meal bottom sheet header with listening animation
  - Voice command examples shown on unknown command
- 2026-02-25: Expanded recipe batch generator (8 recipes per request):
  - Fixed distribution: 1 desayuno, 1 merienda, 3 almuerzos, 3 cenas
  - selectBatchRecipes() picks from mealSlot-tagged recipes with macro preference weighting
  - 7-day plan rotates the 8 recipes across days
  - New recipe fields: steps (string[]), prepTimeMin, difficulty (fácil/media/difícil), batchCookingNotes, localReplacements, pathologyChecks, mealSlot
  - RecipePathologyChecks: notForDiabetes2, notForHypertension, notForCeliac, notForLactoseIntolerance, notForGout
  - isPollo tag added to RecipeTags
  - RecipeIngredient.foodGroup: per-ingredient classification (Proteínas Magras / Carbohidratos Complejos / Grasas Saludables / Verduras Fibrosas / Lácteos / Frutas)
  - Extended micronutrients: vitA, vitC, vitE, vitK, vitB1, vitB2, vitB3, vitB6, folate, cholesterol (20 total)
  - RecipeLocalReplacement: ingredient→replacement per country
  - Seed data: all 17 recipes updated with steps, difficulty, prepTime, batchCookingNotes, pathologyChecks, mealSlots, ingredient foodGroups, localReplacements
  - Recipe forms (new + edit) updated with all new fields
  - Meal bottom sheet: shows steps (collapsible), prepTime + difficulty, ingredient foodGroup badges, batch cooking notes, local replacements (filtered by userCountry), pathology warning badges
  - Plan detail: shows prepTime + difficulty on meal cards
- 2026-02-24: Added full gamification system:
  - B2C: XP + Levels (13 thresholds), streak tracking (current/best), achievement badges (15 in catalog)
  - B2C Today page: XP/level progress bar, streak widget, active challenges section with rule progress
  - B2C Insights page: "Vitrina de Logros" achievement showcase grouped by category, XP summary
  - B2B: Challenge constructor at /b2b/challenges with rule builder (8 rule types: adherence, meals, substitutions, dislikes, check-ins, macros, shopping list, away events)
  - B2B: Challenge assignment to clients (all/individual audience), evaluation engine
  - B2B: Client detail page challenge panel (assign/unassign, progress tracking)
  - New DB tables: achievements, userAchievements, challenges, challengeRules, challengeAssignments
  - XP fields added to userSettings: totalXp, level, currentStreak, bestStreak, lastStreakDate
  - Evaluation engine: evaluates challenge rules against existing data (mealTracking, plans, checkIns, etc.)
  - Celebratory toasts for level-ups, XP gains, and new achievements
  - XP granted on meal completion (+10 XP) with real-time feedback

## Architecture
- **Frontend**: React + Vite + Wouter (routing) + TanStack Query + Tailwind CSS + shadcn/ui
- **Backend**: Express.js with JWT auth middleware
- **Database**: PostgreSQL with Drizzle ORM
- **Auth**: JWT tokens stored in localStorage ('wizfood_token')
- **API**: All routes prefixed with /api

### Key Files
- `shared/schema.ts` - Drizzle schema definitions
- `server/routes.ts` - API routes
- `server/storage.ts` - Database CRUD operations
- `server/auth.ts` - JWT auth helpers + middleware
- `server/seed.ts` - Seed data (runs on startup)
- `server/db.ts` - Database connection
- `client/src/hooks/use-auth.tsx` - Auth context with JWT
- `client/src/lib/queryClient.ts` - API helper with JWT token injection

### API Endpoints
- POST /api/auth/register, POST /api/auth/login, GET /api/me
- POST /api/auth/forgot-password (rate-limited, returns reset link for MVP)
- POST /api/auth/reset-password (validates token, updates password)
- GET/POST/PUT /api/profile
- GET /api/food-groups, GET /api/conditions
- GET/POST/PUT/DELETE /api/recipes
- POST /api/plans/generate, GET /api/plans, GET /api/plans/:id
- PUT /api/plans/:planId/meals/track (update meal completion/grams/feedback)
- GET /api/plans/:planId/alternatives/:recipeId (get smart alternative recipes)
- POST /api/plans/:planId/meals/substitute (replace meal recipe, creates new version)
- GET/POST/PUT/DELETE /api/check-ins (user-scoped body evolution tracking)
- GET /api/b2b/clients, POST /api/b2b/clients
- PUT /api/b2b/clients/:clientId (update name/email)
- GET/PUT /api/b2b/clients/:clientId/profile (read/update nutritional profile)
- GET /api/b2b/clients/:clientId/plans
- POST /api/b2b/clients/:clientId/plans/generate (generate plan using client's profile)
- GET /api/b2b/clients/:clientId/check-ins (read client's check-ins)
- GET/PATCH /api/b2b/plans/:id, POST /api/b2b/plans/:id/publish
- GET/POST /api/b2b/templates (plan template CRUD)
- POST /api/b2b/templates/from-plan/:planId (create template from existing plan)
- POST /api/b2b/templates/:id/apply/:clientId (apply template to client)
- PUT/DELETE /api/b2b/templates/:id
- GET/POST /api/b2b/clients/:clientId/notes (coach notes/workflow)
- DELETE /api/b2b/notes/:id
- GET /api/b2b/alerts, POST /api/b2b/alerts/:id/resolve, DELETE /api/b2b/alerts/:id
- POST /api/b2b/triggers/scan (automated risk analysis)
- GET /api/b2b/dashboard (risk dashboard with client scoring)
- GET /api/b2b/clients/:clientId/report (detailed progress report)
- GET /api/today (aggregated daily dashboard data for B2C)
- GET /api/insights (weekly compliance analytics)
- GET/PUT /api/settings (user meal schedule, water goal, reminders)
- PUT /api/water (daily water tracking)
- POST/GET /api/away-events (away-from-home meal context)
- GET /api/away-options (country-specific away meal options with restriction filtering)
- GET /api/gamification (full gamification state: XP, level, achievements, challenges)
- POST /api/gamification/xp (grant XP for actions)
- POST /api/gamification/evaluate (evaluate challenges + check achievements for current user)
- GET/POST/PUT/DELETE /api/b2b/challenges (challenge CRUD for coaches)
- GET /api/b2b/clients/:clientId/challenges (client's assigned challenges)
- POST /api/b2b/clients/:clientId/challenges/:challengeId/assign (assign challenge)
- DELETE /api/b2b/assignments/:id (unassign challenge)
- POST /api/b2b/challenges/evaluate-all (batch evaluate all clients)

## User Preferences
- Dark theme with neon lime (#a3e635) primary and violet (#a855f7) secondary
- Plus Jakarta Sans typography
- Glass-morphism card effects
- Bottom navigation (role-specific tabs)
- Large rounded borders (1rem)
- Spanish language UI

## Project Structure
```
client/src/
  pages/ - All page components (incl. forgot-password.tsx, reset-password.tsx)
  hooks/use-auth.tsx - Auth context
  components/ - Layout + shadcn/ui components
  lib/ - queryClient, utils
server/
  index.ts - Express app entry
  routes.ts - API routes
  storage.ts - DB operations
  auth.ts - JWT middleware
  seed.ts - Initial data seeding
  db.ts - PG connection
shared/
  schema.ts - Drizzle schema
```
