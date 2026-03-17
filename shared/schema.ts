import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, timestamp, boolean, real, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ─── USERS ───
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  password: text("password").notNull(),
  role: text("role").notNull().default("B2C"),
  coachId: varchar("coach_id"),
  createdAt: timestamp("created_at").defaultNow(),
  staffVerified: boolean("staff_verified").default(false),
  staffVerifiedAt: timestamp("staff_verified_at"),
  staffVerifiedByUserId: varchar("staff_verified_by_user_id"),
  adminVerified: boolean("admin_verified").default(false),
  adminVerifiedAt: timestamp("admin_verified_at"),
  pendingAdminAcceptance: boolean("pending_admin_acceptance").default(false),
  inviteToken: text("invite_token"),
  logoUrl: text("logo_url"),
  passwordChangedAt: timestamp("password_changed_at"),
  disabled: boolean("disabled").default(false),
  disabledAt: timestamp("disabled_at"),
  disabledReason: text("disabled_reason"),
  lastLoginAt: timestamp("last_login_at"),
});

// ─── LOGIN LOGS ───
export const loginLogs = pgTable("login_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  loggedAt: timestamp("logged_at").defaultNow(),
}, (table) => [
  index("login_logs_user_idx").on(table.userId),
  index("login_logs_logged_at_idx").on(table.loggedAt),
]);

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ─── INVITATIONS ───
export const invitations = pgTable("invitations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: text("token").notNull().unique(),
  nutritionistId: varchar("nutritionist_id").notNull(),
  country: text("country"),
  clientEmail: text("client_email"),
  clientName: text("client_name"),
  expiresAt: timestamp("expires_at"),
  usedAt: timestamp("used_at"),
  usedByUserId: varchar("used_by_user_id"),
  lastSentAt: timestamp("last_sent_at"),
  sentCount: integer("sent_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});
export type Invitation = typeof invitations.$inferSelect;

// ─── COUNTRIES ───
export const ALLOWED_COUNTRY_CODES = [
  "AR", "PY", "UY", "CL", "BR", "PE", "CO", "EC", "VE", "BO", "MX", "ES", "US", "GLOBAL",
] as const;
export type CountryCode = (typeof ALLOWED_COUNTRY_CODES)[number];

export const COUNTRY_OPTIONS: { code: CountryCode; label: string; flag: string }[] = [
  { code: "AR", label: "Argentina", flag: "🇦🇷" },
  { code: "PY", label: "Paraguay", flag: "🇵🇾" },
  { code: "UY", label: "Uruguay", flag: "🇺🇾" },
  { code: "CL", label: "Chile", flag: "🇨🇱" },
  { code: "BR", label: "Brasil", flag: "🇧🇷" },
  { code: "PE", label: "Perú", flag: "🇵🇪" },
  { code: "CO", label: "Colombia", flag: "🇨🇴" },
  { code: "EC", label: "Ecuador", flag: "🇪🇨" },
  { code: "VE", label: "Venezuela", flag: "🇻🇪" },
  { code: "BO", label: "Bolivia", flag: "🇧🇴" },
  { code: "MX", label: "México", flag: "🇲🇽" },
  { code: "ES", label: "España", flag: "🇪🇸" },
  { code: "US", label: "Estados Unidos", flag: "🇺🇸" },
  { code: "GLOBAL", label: "Global", flag: "🌍" },
];

export function isValidCountryCode(code: string): code is CountryCode {
  return (ALLOWED_COUNTRY_CODES as readonly string[]).includes(code);
}

export function getCountryLabel(code: string | null | undefined): string {
  if (!code) return "Global";
  return COUNTRY_OPTIONS.find(c => c.code === code)?.label || code;
}

export function getCountryFlag(code: string | null | undefined): string {
  if (!code || code === "GLOBAL") return "🌍";
  return COUNTRY_OPTIONS.find(c => c.code === code)?.flag || "🌍";
}

// ─── PROFILES ───
export const profiles = pgTable("profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().unique(),
  age: integer("age"),
  sex: text("sex"),
  height: integer("height"),
  weight: integer("weight"),
  activityLevel: text("activity_level"),
  goal: text("goal"),
  dietStyle: text("diet_style"),
  macroType: text("macro_type"),
  mealsPerDay: integer("meals_per_day").default(3),
  bmrKcal: integer("bmr_kcal"),
  calorieTargetKcal: integer("calorie_target_kcal"),
  proteinPct: integer("protein_pct"),
  carbsPct: integer("carbs_pct"),
  fatPct: integer("fat_pct"),
  restrictions: jsonb("restrictions").$type<string[]>().default([]),
  allergies: jsonb("allergies").$type<string[]>().default([]),
  conditions: jsonb("conditions").$type<string[]>().default([]),
  lastMenstruationDate: text("last_menstruation_date"),
  noMenstruo: boolean("no_menstruo").default(false),
  fatMassKg: real("fat_mass_kg"),
  muscleMassKg: real("muscle_mass_kg"),
  waistCm: real("waist_cm"),
  hipCm: real("hip_cm"),
  country: text("country"),
  noPork: boolean("no_pork").default(false),
  noRedMeat: boolean("no_red_meat").default(false),
  noLegumes: boolean("no_legumes").default(false),
  mate: boolean("mate").default(false),
  spicy: boolean("spicy").default(true),
  kosherRequired: boolean("kosher_required").default(false),
  bodyFatPercent: real("body_fat_percent"),
  leanMassKg: real("lean_mass_kg"),
  bmrMeasured: integer("bmr_measured"),
  computedBmr: integer("computed_bmr"),
  computedTdee: integer("computed_tdee"),
  lastTargetKcal: integer("last_target_kcal"),
  lastMacros: jsonb("last_macros").$type<{ proteinG: number; carbsG: number; fatG: number }>(),
});

export const insertProfileSchema = createInsertSchema(profiles).omit({ id: true });
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Profile = typeof profiles.$inferSelect;

// ─── FOOD GROUPS ───
export const foodGroups = pgTable("food_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
});
export type FoodGroup = typeof foodGroups.$inferSelect;

// ─── CONDITIONS ───
export const conditions = pgTable("conditions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull().unique(),
});
export type Condition = typeof conditions.$inferSelect;

// ─── RECIPES ───
export const RECIPE_TAG_LABELS: Record<string, string> = {
  glutenFree: "Sin gluten",
  lactoseFree: "Sin lactosa",
  isFish: "Es pescado",
  isSeafood: "Es marisco",
  notForDiverticulosis: "No apto divertículos",
  pork: "Contiene cerdo",
  isPollo: "Es pollo",
  redMeat: "Carne roja",
  legumes: "Legumbres",
  spicy: "Picante",
  hasMate: "Con mate",
  isKosher: "Kosher",
};

export const RECIPE_TAG_KEYS = Object.keys(RECIPE_TAG_LABELS) as Array<keyof typeof RECIPE_TAG_LABELS>;

export interface RecipeTags {
  glutenFree?: boolean;
  lactoseFree?: boolean;
  isFish?: boolean;
  isSeafood?: boolean;
  notForDiverticulosis?: boolean;
  pork?: boolean;
  isPollo?: boolean;
  redMeat?: boolean;
  legumes?: boolean;
  spicy?: boolean;
  hasMate?: boolean;
  isKosher?: boolean;
}

export const MACRO_TYPES = [
  "KETO",
  "LOW_CARB",
  "BALANCED",
  "HIGH_CARB",
  "HIGH_PROTEIN",
  "HIGH_FAT",
  "HIGH_FIBER",
  "MEDITERRANEAN",
  "VEGETARIAN",
  "VEGAN",
] as const;

export type MacroType = (typeof MACRO_TYPES)[number];

export const MACRO_TYPE_LABELS: Record<MacroType, string> = {
  KETO: "Keto",
  LOW_CARB: "Low Carb",
  BALANCED: "Equilibrado",
  HIGH_CARB: "Alto en Carbohidratos",
  HIGH_PROTEIN: "Alto en Proteína",
  HIGH_FAT: "Alto en Grasas",
  HIGH_FIBER: "Alto en Fibra",
  MEDITERRANEAN: "Mediterráneo",
  VEGETARIAN: "Vegetariano",
  VEGAN: "Vegano",
};

export function getMacroTypeLabel(value: string | null | undefined): string {
  if (!value) return "Equilibrado";
  return MACRO_TYPE_LABELS[value as MacroType] || value;
}

export interface RecipeMicronutrients {
  fiber?: number;
  iron?: number;
  calcium?: number;
  vitD?: number;
  vitB12?: number;
  zinc?: number;
  magnesium?: number;
  potassium?: number;
  sodium?: number;
  omega3?: number;
  vitA?: number;
  vitC?: number;
  vitE?: number;
  vitK?: number;
  vitB1?: number;
  vitB2?: number;
  vitB3?: number;
  vitB6?: number;
  folate?: number;
  cholesterol?: number;
}

export const MICRONUTRIENT_LABELS: Record<keyof RecipeMicronutrients, { label: string; unit: string }> = {
  fiber: { label: "Fibra", unit: "g" },
  iron: { label: "Hierro", unit: "mg" },
  calcium: { label: "Calcio", unit: "mg" },
  vitA: { label: "Vitamina A", unit: "µg" },
  vitC: { label: "Vitamina C", unit: "mg" },
  vitD: { label: "Vitamina D", unit: "µg" },
  vitE: { label: "Vitamina E", unit: "mg" },
  vitK: { label: "Vitamina K", unit: "µg" },
  vitB1: { label: "Vitamina B1", unit: "mg" },
  vitB2: { label: "Vitamina B2", unit: "mg" },
  vitB3: { label: "Vitamina B3", unit: "mg" },
  vitB6: { label: "Vitamina B6", unit: "mg" },
  vitB12: { label: "Vitamina B12", unit: "µg" },
  folate: { label: "Folato", unit: "µg" },
  zinc: { label: "Zinc", unit: "mg" },
  magnesium: { label: "Magnesio", unit: "mg" },
  potassium: { label: "Potasio", unit: "mg" },
  sodium: { label: "Sodio", unit: "mg" },
  omega3: { label: "Omega-3", unit: "g" },
  cholesterol: { label: "Colesterol", unit: "mg" },
};

export const MICRONUTRIENT_KEYS = Object.keys(MICRONUTRIENT_LABELS) as Array<keyof RecipeMicronutrients>;

export const INGREDIENT_FOOD_GROUPS = [
  'Proteínas Magras',
  'Carbohidratos Complejos',
  'Grasas Saludables',
  'Verduras Fibrosas',
  'Lácteos',
  'Frutas',
] as const;
export type IngredientFoodGroup = typeof INGREDIENT_FOOD_GROUPS[number];

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  availability?: 'common' | 'medium' | 'rare';
  foodGroup?: IngredientFoodGroup;
  canonicalId?: string;
  preparationTag?: string;
}

export interface RecipeLocalReplacement {
  ingredient: string;
  replacement: string;
  country: string;
}

export interface RecipePathologyChecks {
  notForDiabetes2?: boolean;
  notForHypertension?: boolean;
  notForCeliac?: boolean;
  notForLactoseIntolerance?: boolean;
  notForGout?: boolean;
}

export const PATHOLOGY_CHECK_LABELS: Record<keyof RecipePathologyChecks, string> = {
  notForDiabetes2: "No apta para Diabetes Tipo 2",
  notForHypertension: "No apta para Hipertensión",
  notForCeliac: "No apta para Celiaquía",
  notForLactoseIntolerance: "No apta para Intolerancia a Lactosa",
  notForGout: "No apta para Hiperuricemia/Gota",
};

export const PATHOLOGY_CHECK_KEYS = Object.keys(PATHOLOGY_CHECK_LABELS) as Array<keyof RecipePathologyChecks>;

export const MEAL_SLOTS = ['desayuno', 'almuerzo', 'cena', 'merienda'] as const;
export type MealSlot = typeof MEAL_SLOTS[number];

export const DIFFICULTY_LEVELS = ['fácil', 'media', 'difícil'] as const;
export type DifficultyLevel = typeof DIFFICULTY_LEVELS[number];

export const recipes = pgTable("recipes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  nameNormalized: text("name_normalized"),
  description: text("description").notNull().default(""),
  calories: integer("calories").notNull().default(0),
  protein: integer("protein").notNull().default(0),
  carbs: integer("carbs").notNull().default(0),
  fat: integer("fat").notNull().default(0),
  macroType: text("macro_type").notNull().default("BALANCED"),
  image: text("image"),
  createdBy: varchar("created_by"),
  ownerNutritionistId: varchar("owner_nutritionist_id"),
  isGlobal: boolean("is_global").notNull().default(false),
  createdByRole: text("created_by_role"),
  tags: jsonb("tags").$type<RecipeTags>().default({}),
  micronutrients: jsonb("micronutrients").$type<RecipeMicronutrients>().default({}),
  ingredients: jsonb("ingredients").$type<RecipeIngredient[]>().default([]),
  country: text("country"),
  servingGrams: integer("serving_grams").notNull().default(100),
  nutriSource: text("nutri_source"),
  dataComplete: boolean("data_complete").default(false),
  steps: jsonb("steps").$type<string[]>().default([]),
  prepTimeMin: integer("prep_time_min"),
  difficulty: text("difficulty").$type<DifficultyLevel>(),
  batchCookingNotes: text("batch_cooking_notes"),
  localReplacements: jsonb("local_replacements").$type<RecipeLocalReplacement[]>().default([]),
  pathologyChecks: jsonb("pathology_checks").$type<RecipePathologyChecks>().default({}),
  mealSlot: text("meal_slot").$type<MealSlot>(),
  active: boolean("active").notNull().default(true),
});
export type Recipe = typeof recipes.$inferSelect;

// ─── RECIPE ↔ FOOD GROUPS (M2M) ───
export const recipeFoodGroups = pgTable("recipe_food_groups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recipeId: varchar("recipe_id").notNull(),
  foodGroupId: varchar("food_group_id").notNull(),
});

// ─── RECIPE ↔ CONDITIONS (M2M, contraindicated) ───
export const recipeConditions = pgTable("recipe_conditions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  recipeId: varchar("recipe_id").notNull(),
  conditionId: varchar("condition_id").notNull(),
});

// ─── INGREDIENT CATALOG ───
export const ingredientCatalog = pgTable("ingredient_catalog", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  canonicalName: text("canonical_name").notNull(),
  aliases: jsonb("aliases").$type<string[]>().default([]),
  country: text("country"),
  foodGroup: text("food_group"),
  ownerNutritionistId: varchar("owner_nutritionist_id"),
  isGlobal: boolean("is_global").notNull().default(true),
});
export type IngredientCatalogEntry = typeof ingredientCatalog.$inferSelect;

// ─── PLANS ───
export const plans = pgTable("plans", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("DRAFT"),
  macroType: text("macro_type"),
  createdAt: timestamp("created_at").defaultNow(),
  submittedAt: timestamp("submitted_at"),
  reviewedAt: timestamp("reviewed_at"),
  reviewerUserId: varchar("reviewer_user_id"),
  reviewNotes: text("review_notes"),
  targetKcal: integer("target_kcal"),
  targetProteinG: integer("target_protein_g"),
  targetCarbsG: integer("target_carbs_g"),
  targetFatG: integer("target_fat_g"),
  kcalTolerancePct: integer("kcal_tolerance_pct").default(7),
  proteinTolerancePct: integer("protein_tolerance_pct").default(10),
  carbTolerancePct: integer("carb_tolerance_pct").default(15),
  fatTolerancePct: integer("fat_tolerance_pct").default(15),
  recommendations: text("recommendations"),
});
export type Plan = typeof plans.$inferSelect;
export type PlanStatus = "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";

// ─── PLAN VERSIONS ───
export const planVersions = pgTable("plan_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  planId: varchar("plan_id").notNull(),
  version: integer("version").notNull().default(1),
  meals: jsonb("meals").$type<PlanMealData[]>().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow(),
});
export type PlanVersion = typeof planVersions.$inferSelect;

export interface PlanMealData {
  day: number;
  type: string;
  recipeId: string;
  prescribedGrams: number;
  prescribedKcal?: number;
  prescribedProteinG?: number;
  prescribedCarbsG?: number;
  prescribedFatG?: number;
  status?: "PENDING" | "COMPLETED";
  originalRecipeId?: string;
  substitutedAt?: string;
  repeated?: boolean;
  repeatedReason?: "INSUFFICIENT_LIBRARY";
}

export type MealSlot = "Desayuno" | "Almuerzo" | "Merienda" | "Cena";

export const MEAL_DISTRIBUTION: Record<number, Record<string, number>> = {
  3: { Desayuno: 0.30, Almuerzo: 0.40, Cena: 0.30 },
  4: { Desayuno: 0.25, Almuerzo: 0.35, Merienda: 0.15, Cena: 0.25 },
  5: { Desayuno: 0.20, Almuerzo: 0.30, Merienda: 0.10, "Merienda 2": 0.10, Cena: 0.30 },
};

export function scaleNutrition(recipe: { calories: number; protein: number; carbs: number; fat: number; servingGrams?: number | null; micronutrients?: RecipeMicronutrients | null }, grams: number): { calories: number; protein: number; carbs: number; fat: number; micronutrients: RecipeMicronutrients } {
  const base = recipe.servingGrams || 100;
  const factor = grams / base;
  const micro = recipe.micronutrients || {};
  const scaledMicro: RecipeMicronutrients = {};
  for (const key of MICRONUTRIENT_KEYS) {
    if (micro[key] !== undefined && micro[key] !== null) {
      scaledMicro[key] = Math.round(((micro[key] as number) * factor) * 10) / 10;
    }
  }
  return {
    calories: Math.round(recipe.calories * factor),
    protein: Math.round(recipe.protein * factor),
    carbs: Math.round(recipe.carbs * factor),
    fat: Math.round(recipe.fat * factor),
    micronutrients: scaledMicro,
  };
}

export function computeDelta(prescribedGrams: number, consumedGrams: number): { deltaGrams: number; deltaPct: number; label: string; severity: 'ok' | 'warn' | 'over' } {
  const delta = consumedGrams - prescribedGrams;
  const pct = prescribedGrams > 0 ? Math.round((delta / prescribedGrams) * 100) : 0;
  const absPct = Math.abs(pct);
  let label = '= prescrito';
  let severity: 'ok' | 'warn' | 'over' = 'ok';
  if (delta > 0) {
    label = `+${delta}g (${absPct}% más)`;
    severity = absPct > 15 ? 'over' : absPct > 5 ? 'warn' : 'ok';
  } else if (delta < 0) {
    label = `${delta}g (${absPct}% menos)`;
    severity = absPct > 15 ? 'over' : absPct > 5 ? 'warn' : 'ok';
  }
  return { deltaGrams: delta, deltaPct: pct, label, severity };
}

// ─── MEAL TRACKING (per-meal interaction data) ───
export const mealTracking = pgTable("meal_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  planId: varchar("plan_id").notNull(),
  userId: varchar("user_id").notNull(),
  day: integer("day").notNull(),
  mealType: text("meal_type").notNull(),
  completed: boolean("completed").default(false),
  gramsConsumed: real("grams_consumed"),
  feedback: text("feedback"), // 'like' | 'dislike' | null
  portionUnit: text("portion_unit"),
  portionQty: real("portion_qty"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertMealTrackingSchema = createInsertSchema(mealTracking).omit({ id: true, updatedAt: true });
export type InsertMealTracking = z.infer<typeof insertMealTrackingSchema>;
export type MealTracking = typeof mealTracking.$inferSelect;

// ─── CHECK-INS (body composition tracking) ───
export const checkIns = pgTable("check_ins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  date: text("date").notNull(),
  weight: real("weight"),
  fatMassKg: real("fat_mass_kg"),
  muscleMassKg: real("muscle_mass_kg"),
  waistCm: real("waist_cm"),
  hipCm: real("hip_cm"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertCheckInSchema = createInsertSchema(checkIns).omit({ id: true, createdAt: true });
export type InsertCheckIn = z.infer<typeof insertCheckInSchema>;
export type CheckIn = typeof checkIns.$inferSelect;

// ─── WEEKLY CHECK-INS ───
export const weeklyCheckins = pgTable("weekly_checkins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  weekStart: text("week_start").notNull(),
  weightEntries: jsonb("weight_entries").$type<number[]>().default([]),
  weightAvg: real("weight_avg"),
  hunger: integer("hunger"),
  energy: integer("energy"),
  adherencePct: integer("adherence_pct"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertWeeklyCheckinSchema = createInsertSchema(weeklyCheckins).omit({ id: true, createdAt: true });
export type InsertWeeklyCheckin = z.infer<typeof insertWeeklyCheckinSchema>;
export type WeeklyCheckin = typeof weeklyCheckins.$inferSelect;

// ─── PHOTO MEAL LOGS (meal check-in by photo) ───
export const photoMealLogs = pgTable("photo_meal_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  photoUrl: text("photo_url").notNull(),
  mealType: text("meal_type").notNull(),
  mealTypeSource: text("meal_type_source").notNull().default("ai"),
  description: text("description"),
  estimatedCalories: integer("estimated_calories"),
  calorieTier: text("calorie_tier"),
  estimatedProteinG: real("estimated_protein_g"),
  estimatedCarbsG: real("estimated_carbs_g"),
  estimatedFatG: real("estimated_fat_g"),
  detectedItems: jsonb("detected_items").$type<string[]>().default([]),
  inPlan: boolean("in_plan").default(false),
  planId: varchar("plan_id"),
  planDay: integer("plan_day"),
  planMealType: text("plan_meal_type"),
  notes: text("notes"),
  source: text("source").notNull().default("photo"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPhotoMealLogSchema = createInsertSchema(photoMealLogs).omit({ id: true, createdAt: true });
export type InsertPhotoMealLog = z.infer<typeof insertPhotoMealLogSchema>;
export type PhotoMealLog = typeof photoMealLogs.$inferSelect;

// ─── PLAN ADJUSTMENTS ───
export const planAdjustments = pgTable("plan_adjustments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  planId: varchar("plan_id").notNull(),
  userId: varchar("user_id").notNull(),
  deltaKcal: integer("delta_kcal").notNull(),
  newTargetKcal: integer("new_target_kcal"),
  reason: text("reason").notNull(),
  appliedBy: text("applied_by").notNull().default("AI"),
  weeklyCheckinId: varchar("weekly_checkin_id"),
  createdAt: timestamp("created_at").defaultNow(),
});
export type PlanAdjustment = typeof planAdjustments.$inferSelect;

// ─── PASSWORD RESET TOKENS ───
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;

// ─── SHOPPING LIST ITEMS (checked state per user+plan) ───
export const shoppingListItems = pgTable("shopping_list_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  planId: varchar("plan_id").notNull(),
  userId: varchar("user_id").notNull(),
  itemKey: text("item_key").notNull(),
  checked: boolean("checked").default(false),
});
export type ShoppingListItem = typeof shoppingListItems.$inferSelect;

// ─── USER SETTINGS (meal schedule, water goal, reminders) ───
export interface MealScheduleEntry {
  mealType: string;
  time: string; // HH:mm
}

export const userSettings = pgTable("user_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().unique(),
  mealSchedule: jsonb("meal_schedule").$type<MealScheduleEntry[]>().default([]),
  waterGoalGlasses: integer("water_goal_glasses").default(8),
  enableReminders: boolean("enable_reminders").default(true),
  totalXp: integer("total_xp").default(0),
  level: integer("level").default(1),
  currentStreak: integer("current_streak").default(0),
  bestStreak: integer("best_streak").default(0),
  lastStreakDate: text("last_streak_date"),
});
export type UserSettings = typeof userSettings.$inferSelect;

// ─── WATER TRACKING ───
export const waterTracking = pgTable("water_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  date: text("date").notNull(),
  glasses: integer("glasses").default(0),
});
export type WaterTracking = typeof waterTracking.$inferSelect;

// ─── AWAY FROM HOME EVENTS ───
export const awayEvents = pgTable("away_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  planId: varchar("plan_id"),
  date: text("date").notNull(),
  day: integer("day"),
  mealType: text("meal_type"),
  context: text("context").notNull(), // 'restaurant' | 'kiosk' | 'travel'
  chosenOption: text("chosen_option"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
});
export type AwayEvent = typeof awayEvents.$inferSelect;

// ─── CONTEXTUAL TIPS ───
export const GENERAL_TIPS: string[] = [
  "Intenta incluir una fuente de proteína en cada comida para mantener la saciedad.",
  "Beber agua antes de las comidas puede ayudarte a controlar las porciones.",
  "Los carbohidratos complejos (avena, arroz integral) aportan energía sostenida.",
  "Las grasas saludables (aguacate, frutos secos, aceite de oliva) son esenciales para tu organismo.",
  "La fibra mejora la digestión y te ayuda a sentirte satisfecho/a por más tiempo.",
  "Mastica despacio; tu cerebro tarda ~20 min en registrar la saciedad.",
  "Intenta comer al menos 5 porciones de frutas y verduras al día.",
  "Evita saltarte comidas; tu metabolismo funciona mejor con regularidad.",
  "Los snacks saludables entre comidas previenen atracones.",
  "Prioriza alimentos reales sobre procesados siempre que puedas.",
];

export const CYCLE_PHASE_TIPS: Record<string, string[]> = {
  menstrual: [
    "Fase menstrual: prioriza alimentos ricos en hierro (legumbres, espinacas, carne roja magra).",
    "El magnesio puede ayudar con calambres — chocolate negro >70% en pequeñas cantidades.",
    "Es normal sentir más cansancio; escucha a tu cuerpo y no te exijas de más.",
  ],
  follicular: [
    "Fase folicular: tu energía aumenta. Buen momento para variar tu alimentación.",
    "Incluye carbohidratos complejos y proteínas para aprovechar el pico de energía.",
    "Los alimentos fermentados (yogur, kéfir) apoyan tu digestión en esta fase.",
  ],
  ovulatory: [
    "Fase ovulatoria: momento de mayor energía. Verduras frescas y fibra son ideales.",
    "Aprovecha para incorporar alimentos ricos en zinc y vitamina C.",
    "Mantente hidratada — tu cuerpo puede necesitar más agua en esta etapa.",
  ],
  luteal: [
    "Fase lútea: posibles antojos. Opta por grasas saludables y reduce la sal.",
    "El calcio y la vitamina B6 pueden ayudar con síntomas premenstruales.",
    "Alimentos ricos en triptófano (plátano, pavo, avena) pueden mejorar tu ánimo.",
  ],
};

export const AWAY_CONTEXT_LABELS: Record<string, string> = {
  restaurant: "Restaurante",
  kiosk: "Kiosco / Cafetería",
  travel: "De viaje",
};

export const AWAY_CONTEXT_TIPS: Record<string, string[]> = {
  restaurant: [
    "Pide las salsas aparte para controlar las cantidades.",
    "Elige platos a la plancha, al horno o al vapor en lugar de fritos.",
    "Empieza con una ensalada o sopa para controlar la porción principal.",
  ],
  kiosk: [
    "Busca opciones con proteína: huevos duros, frutos secos, yogur natural.",
    "Evita bebidas azucaradas; elige agua o infusiones sin azúcar.",
    "Un sándwich integral con proteína es mejor opción que bollería.",
  ],
  travel: [
    "Lleva snacks saludables preparados: frutas, frutos secos, barritas de proteína.",
    "Mantente hidratado/a — es fácil olvidar beber agua cuando viajas.",
    "Busca opciones con verduras y proteína en paradas de carretera.",
  ],
};

// ─── PORTION UNITS & CONVERSIONS ───
export const PORTION_UNITS: { value: string; label: string; gramsDefault: number }[] = [
  { value: 'g', label: 'gramos', gramsDefault: 1 },
  { value: 'taza', label: 'taza', gramsDefault: 240 },
  { value: 'cucharada', label: 'cucharada', gramsDefault: 15 },
  { value: 'cucharadita', label: 'cucharadita', gramsDefault: 5 },
  { value: 'unidad', label: 'unidad', gramsDefault: 100 },
  { value: 'rodaja', label: 'rodaja', gramsDefault: 30 },
  { value: 'bife', label: 'bife', gramsDefault: 200 },
  { value: 'milanesa', label: 'milanesa', gramsDefault: 150 },
  { value: 'feta', label: 'feta', gramsDefault: 30 },
];

export function convertToGrams(unit: string, qty: number): number {
  const u = PORTION_UNITS.find(p => p.value === unit);
  return Math.round((u?.gramsDefault ?? 1) * qty);
}

// ─── COUNTRY-SPECIFIC INGREDIENT ALIASES ───
export const INGREDIENT_ALIASES: Record<string, Record<string, string>> = {
  AR: {
    'aguacate': 'palta',
    'banana': 'banana',
    'plátano': 'banana',
    'judías': 'porotos',
    'frijoles': 'porotos',
    'alubias': 'porotos',
    'maíz': 'choclo',
    'melocotón': 'durazno',
    'patata': 'papa',
    'pimiento': 'morrón',
    'pimiento rojo': 'morrón rojo',
    'zumo': 'jugo',
    'mantequilla': 'manteca',
    'nata': 'crema',
    'cacahuete': 'maní',
    'calabacín': 'zapallito',
    'calabaza': 'zapallo',
    'judías verdes': 'chauchas',
    'tomate cherry': 'tomate cherry',
    'fresas': 'frutillas',
    'pomelo': 'pomelo',
    'cerdo': 'cerdo',
    'cebolla morada': 'cebolla morada',
  },
  MX: {
    'patata': 'papa',
    'judías': 'frijoles',
    'alubias': 'frijoles',
    'melocotón': 'durazno',
    'plátano': 'plátano',
    'zumo': 'jugo',
    'mantequilla': 'mantequilla',
    'nata': 'crema',
    'cacahuete': 'cacahuate',
    'calabacín': 'calabacita',
    'pimiento rojo': 'chile morrón',
    'pimiento': 'chile morrón',
    'fresas': 'fresas',
    'judías verdes': 'ejotes',
    'maíz': 'elote',
    'calabaza': 'calabaza',
  },
  UY: {
    'aguacate': 'palta',
    'plátano': 'banana',
    'judías': 'porotos',
    'frijoles': 'porotos',
    'maíz': 'choclo',
    'melocotón': 'durazno',
    'patata': 'papa',
    'pimiento rojo': 'morrón rojo',
    'pimiento': 'morrón',
    'zumo': 'jugo',
    'mantequilla': 'manteca',
    'nata': 'crema',
    'cacahuete': 'maní',
    'calabacín': 'zapallito',
    'calabaza': 'zapallo',
    'judías verdes': 'chauchas',
    'fresas': 'frutillas',
  },
  CL: {
    'aguacate': 'palta',
    'plátano': 'plátano',
    'judías': 'porotos',
    'frijoles': 'porotos',
    'maíz': 'choclo',
    'melocotón': 'durazno',
    'patata': 'papa',
    'pimiento rojo': 'pimentón rojo',
    'pimiento': 'pimentón',
    'zumo': 'jugo',
    'mantequilla': 'mantequilla',
    'cacahuete': 'maní',
    'calabacín': 'zapallo italiano',
    'calabaza': 'zapallo',
    'judías verdes': 'porotos verdes',
    'fresas': 'frutillas',
  },
  BR: {
    'aguacate': 'abacate',
    'plátano': 'banana',
    'judías': 'feijão',
    'frijoles': 'feijão',
    'maíz': 'milho',
    'melocotón': 'pêssego',
    'patata': 'batata',
    'pimiento rojo': 'pimentão vermelho',
    'pimiento': 'pimentão',
    'zumo': 'suco',
    'mantequilla': 'manteiga',
    'nata': 'creme de leite',
    'cacahuete': 'amendoim',
    'calabacín': 'abobrinha',
    'calabaza': 'abóbora',
    'fresas': 'morangos',
    'pollo': 'frango',
    'huevo': 'ovo',
    'arroz': 'arroz',
    'leche': 'leite',
  },
  PE: {
    'aguacate': 'palta',
    'plátano': 'plátano',
    'judías': 'frijoles',
    'maíz': 'choclo',
    'melocotón': 'durazno',
    'patata': 'papa',
    'pimiento rojo': 'ají panca',
    'pimiento': 'ají',
    'zumo': 'jugo',
    'mantequilla': 'mantequilla',
    'cacahuete': 'maní',
    'calabacín': 'zapallito',
    'calabaza': 'zapallo',
    'fresas': 'fresas',
    'judías verdes': 'vainitas',
    'camote': 'camote',
  },
  CO: {
    'aguacate': 'aguacate',
    'plátano': 'banano',
    'judías': 'fríjoles',
    'frijoles': 'fríjoles',
    'maíz': 'mazorca',
    'melocotón': 'durazno',
    'patata': 'papa',
    'pimiento rojo': 'pimentón rojo',
    'pimiento': 'pimentón',
    'zumo': 'jugo',
    'mantequilla': 'mantequilla',
    'cacahuete': 'maní',
    'calabacín': 'calabacín',
    'calabaza': 'ahuyama',
    'fresas': 'fresas',
    'judías verdes': 'habichuelas',
  },
};

export function getIngredientName(canonicalName: string, country: string): string {
  if (!country || country === 'GLOBAL') return canonicalName;
  const aliases = INGREDIENT_ALIASES[country];
  if (!aliases) return canonicalName;
  const lower = canonicalName.toLowerCase().trim();
  const alias = aliases[lower];
  if (alias) {
    return canonicalName[0] === canonicalName[0].toUpperCase()
      ? alias.charAt(0).toUpperCase() + alias.slice(1)
      : alias;
  }
  return canonicalName;
}

// ─── INGREDIENT NORMALIZATION ───
const PREPARATION_ADJECTIVES = [
  'fresco', 'fresca', 'frescos', 'frescas',
  'cocido', 'cocida', 'cocidos', 'cocidas',
  'enlatado', 'enlatada', 'enlatados', 'enlatadas',
  'congelado', 'congelada', 'congelados', 'congeladas',
  'seco', 'seca', 'secos', 'secas',
  'rallado', 'rallada', 'rallados', 'ralladas',
  'picado', 'picada', 'picados', 'picadas',
  'molido', 'molida', 'molidos', 'molidas',
  'troceado', 'troceada', 'troceados', 'troceadas',
  'cortado', 'cortada', 'cortados', 'cortadas',
  'natural', 'naturales',
  'tostado', 'tostada', 'tostados', 'tostadas',
  'crudo', 'cruda', 'crudos', 'crudas',
  'hervido', 'hervida', 'hervidos', 'hervidas',
  'asado', 'asada', 'asados', 'asadas',
  'frito', 'frita', 'fritos', 'fritas',
  'triturado', 'triturada', 'triturados', 'trituradas',
  'fileteado', 'fileteada', 'fileteados', 'fileteadas',
  'laminado', 'laminada', 'laminados', 'laminadas',
  'deshebrado', 'deshebrada', 'deshebrados', 'deshebradas',
  'horneado', 'horneada', 'horneados', 'horneadas',
  'en conserva', 'en lata', 'en polvo', 'en rodajas', 'en cubos',
  'al vapor', 'a la plancha',
  'orgánico', 'orgánica', 'integral', 'light', 'bajo en grasa', 'sin sal',
];

const SYNONYM_MAP: Record<string, string> = {
  'yema de huevo': 'huevo',
  'clara de huevo': 'huevo',
  'huevos': 'huevo',
  'claras': 'huevo',
  'yemas': 'huevo',
  'claras huevo': 'huevo',
  'huevo duro': 'huevo',
  '1 pieza huevo': 'huevo',
  '2 piezas huevo': 'huevo',
  'pechuga de pollo': 'pollo',
  'pechuga pollo': 'pollo',
  'muslo de pollo': 'pollo',
  'pollo entero': 'pollo',
  'pechuga de pollo deshebrada': 'pollo',
  'carne picada': 'carne',
  'carne picada magra': 'carne',
  'carne molida': 'carne',
  'carne magra': 'carne',
  'carne vacuna magra': 'carne',
  'falda de res': 'carne',
  'falda de res deshebrada': 'carne',
  'falda de res y deshebrada': 'carne',
  'machaca de res': 'carne',
  'pechuga de pavo': 'pavo',
  'filete de pavo': 'pavo',
  'jamon pavo': 'pavo',
  'jamon de pavo': 'pavo',
  'espinacas': 'espinaca',
  'tomates': 'tomate',
  'tomate cherry': 'tomate',
  'tomate triturado': 'tomate',
  'tomates cherry': 'tomate',
  'cebolla morada': 'cebolla',
  'cebolla blanca': 'cebolla',
  'cebolla roja': 'cebolla',
  'cebollas': 'cebolla',
  'pimiento rojo': 'pimiento',
  'pimiento verde': 'pimiento',
  'pimientos': 'pimiento',
  'locote': 'pimiento',
  'locote rojo': 'pimiento',
  'locote verde': 'pimiento',
  'morrón': 'pimiento',
  'morrón rojo': 'pimiento',
  'morrón verde': 'pimiento',
  'arroz blanco': 'arroz',
  'arroz integral': 'arroz',
  'arroz basmati': 'arroz',
  'papas': 'papa',
  'patata': 'papa',
  'patatas': 'papa',
  'batata': 'batata',
  'camote': 'batata',
  'boniato': 'batata',
  'aceite de oliva': 'aceite de oliva',
  'aceite de oliva virgen extra': 'aceite de oliva',
  'aceite oliva': 'aceite de oliva',
  'aove': 'aceite de oliva',
  'aceite de aguacate': 'aceite de aguacate',
  'lechuga romana': 'lechuga',
  'lechuga iceberg': 'lechuga',
  'lechugas': 'lechuga',
  'almendras': 'almendra',
  'nueces': 'nuez',
  'lentejas': 'lenteja',
  'garbanzos': 'garbanzo',
  'frijoles': 'frijol',
  'porotos': 'frijol',
  'frijoles negros': 'frijol',
  'judías': 'frijol',
  'alubias': 'frijol',
  'plátano': 'banana',
  'plátanos': 'banana',
  'bananas': 'banana',
  'fresas': 'fresa',
  'frutillas': 'fresa',
  'arándanos': 'arándano',
  'semillas de chía': 'chía',
  'semillas de chia': 'chía',
  'semillas de sésamo': 'sésamo',
  'semillas de lino': 'linaza',
  'semillas de girasol': 'girasol',
  'queso parmesano': 'queso',
  'queso bajo en grasa': 'queso',
  'queso crema': 'queso',
  'queso rallado': 'queso',
  'queso mozzarella': 'queso',
  'leche entera': 'leche',
  'leche descremada': 'leche',
  'leche desnatada': 'leche',
  'yogur griego': 'yogur',
  'yogur griego natural': 'yogur',
  'yogur natural': 'yogur',
  'copos de avena': 'avena',
  'avena en hojuelas': 'avena',
  'pan integral': 'pan',
  'pan blanco': 'pan',
  'pan tostado': 'pan',
  'tortilla integral': 'tortilla',
  'tortilla de trigo': 'tortilla',
  'tortilla de maiz': 'tortilla',
  'tortilla maiz': 'tortilla',
  'tortilla maiz horneada': 'tortilla',
  'tortillas': 'tortilla',
  'tostadas': 'tostada',
  'tostadas horneadas': 'tostada',
  'horneadas': 'tostada',
  'pasta integral': 'pasta',
  'fideos': 'pasta',
  'proteína whey': 'proteína whey',
  'proteina whey': 'proteína whey',
  'whey protein': 'proteína whey',
  'limón': 'limón',
  'limones': 'limón',
  'lima': 'lima',
  'limas': 'lima',
  'calabacín': 'calabacín',
  'calabacines': 'calabacín',
  'zapallito': 'calabacín',
  'zanahorias': 'zanahoria',
  'espárragos': 'espárrago',
  'espárragos trigueros': 'espárrago',
  'brócoli': 'brócoli',
  'brocoli': 'brócoli',
  'pepinos': 'pepino',
  'aguacate': 'aguacate',
  'palta': 'aguacate',
  'paltas': 'aguacate',
  'sal': 'sal',
  'sal marina': 'sal',
  'pimienta': 'pimienta',
  'pimienta negra': 'pimienta',
  'ajo': 'ajo',
  'ajos': 'ajo',
  'diente de ajo': 'ajo',
  'dientes de ajo': 'ajo',
  'romero': 'romero',
  'albahaca': 'albahaca',
  'albahaca fresca': 'albahaca',
  'orégano': 'orégano',
  'perejil': 'perejil',
  'cilantro': 'cilantro',
  'mostaza': 'mostaza',
  'miel': 'miel',
  'mandioca': 'mandioca',
  'yuca': 'mandioca',
  'quinoa': 'quinoa',
  'quinua': 'quinoa',
  'edamame': 'edamame',
  'rúcula': 'rúcula',
  'rucula': 'rúcula',
  'apio': 'apio',
  'pimentón': 'pimentón',
  'paprika': 'pimentón',
  'páprika': 'pimentón',
  'merluza': 'merluza',
  'salmón': 'salmón',
  'salmón fresco': 'salmón',
  'atún': 'atún',
  'atún en conserva': 'atún',
  'sardina': 'sardina',
  'sardinas': 'sardina',
  'surubí': 'surubí',
  'pacú': 'pacú',
  'dorado': 'dorado',
  'lechuga orejona': 'lechuga',
  'lechuga fileteada': 'lechuga',
  'jitomate': 'tomate',
  'jitomates': 'tomate',
  'jitomate cherry': 'tomate',
  'tomatillo': 'tomate verde',
  'tomatillo verde': 'tomate verde',
  'champinones': 'champiñón',
  'champiñones': 'champiñón',
  'champinones fileteados': 'champiñón',
  'champiñones fileteados': 'champiñón',
  'nopal': 'nopal',
  'nopales': 'nopal',
  'nopal asado': 'nopal',
  'requeson': 'requesón',
  'filete tilapia': 'tilapia',
  'tilapia': 'tilapia',
  'queso panela': 'queso panela',
  'queso panela en cubos': 'queso panela',
  'cebolla morada': 'cebolla',
  'cebolla blanca': 'cebolla',
  'cebolla roja': 'cebolla',
  'cebollas': 'cebolla',
  'cebolla morada y cilantro': 'cebolla',
  'rabano': 'rábano',
  'rabanos': 'rábano',
  'rabano laminado': 'rábano',
  'chile chipotle': 'chile chipotle',
  'chile serrano': 'chile serrano',
  'chile de arbol': 'chile de árbol',
  'chile de arbol (opcional)': 'chile de árbol',
  'epazote': 'epazote',
  'calabacita': 'calabacín',
  'elote': 'elote',
  'elote natural': 'elote',
  'maiz cacahuazintle': 'maíz pozolero',
  'garbanzos': 'garbanzo',
  'garbanzos cocidos': 'garbanzo',
  'habas': 'haba',
  'habas cocidas': 'haba',
  'pepita de calabaza': 'pepita de calabaza',
  'pepitas de calabaza': 'pepita de calabaza',
  'semillas girasol': 'girasol',
  'vinagre de manzana': 'vinagre',
  'vinagre': 'vinagre',
  'pina natural': 'piña',
  'piña': 'piña',
  'achiote en pasta': 'achiote',
  'achiote': 'achiote',
  'aceitunas': 'aceituna',
  'alcaparras': 'alcaparra',
  'jugo de limon': 'limón',
  'mani': 'maní',
  'lentejas cocidas': 'lenteja',
  'arroz integral': 'arroz',
  'quinoa cocida': 'quinoa',
  'avena arrollada': 'avena',
};

export function normalizeIngredientName(raw: string): { canonical: string; preparationTag: string | null; originalDisplay: string } {
  const originalDisplay = raw.trim();
  let s = originalDisplay.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim();

  s = s.replace(/\([^)]*\)\s*/g, '').trim();

  s = s.replace(/^\d+(?:\.\d+)?\s*(?:piezas?|unidades?|g|ml|kg|l|cucharadas?|cucharaditas?|pizcas?|ramas?|rebanadas?|dientes?)\s+/i, '').trim();

  let preparationTag: string | null = null;
  for (const adj of PREPARATION_ADJECTIVES) {
    const adjNorm = adj.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const regex = new RegExp(`\\b${adjNorm}\\b`, "i");
    if (regex.test(s)) {
      preparationTag = adj;
      s = s.replace(regex, "").replace(/\s+/g, " ").trim();
      break;
    }
  }

  s = s.replace(/^de\s+/, "").replace(/\s+de$/, "").trim();

  const synonymKey = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (const [key, value] of Object.entries(SYNONYM_MAP)) {
    const keyNorm = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (synonymKey === keyNorm) {
      s = value;
      break;
    }
  }

  s = s.replace(/\s+/g, " ").trim();
  if (!s) s = originalDisplay.trim().toLowerCase();
  const canonical = s.charAt(0).toUpperCase() + s.slice(1);
  return { canonical, preparationTag, originalDisplay };
}

export function splitCompoundIngredient(name: string): string[] {
  const connectors = /\s+(?:y|e|&|\+)\s+/i;
  if (connectors.test(name)) {
    const parts = name.split(connectors).map(p => p.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every(p => p.length > 2)) {
      return parts;
    }
  }
  return [name];
}

// ─── COUNTRY-SPECIFIC AWAY-FROM-HOME OPTIONS ───
export interface AwayOption {
  name: string;
  type: 'restaurant' | 'kiosk' | 'travel';
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  tags?: string[];
}

export const AWAY_OPTIONS_BY_COUNTRY: Record<string, AwayOption[]> = {
  AR: [
    { name: 'Milanesa con ensalada', type: 'restaurant', calories: 650, protein: 35, carbs: 40, fat: 30, tags: [] },
    { name: 'Parrillada (asado)', type: 'restaurant', calories: 800, protein: 60, carbs: 5, fat: 55, tags: ['glutenFree', 'lactoseFree', 'redMeat'] },
    { name: 'Empanadas (x3)', type: 'kiosk', calories: 550, protein: 22, carbs: 45, fat: 30, tags: [] },
    { name: 'Ensalada César', type: 'restaurant', calories: 400, protein: 25, carbs: 15, fat: 28, tags: [] },
    { name: 'Sándwich de miga', type: 'kiosk', calories: 320, protein: 14, carbs: 30, fat: 16, tags: [] },
  ],
  PY: [
    { name: 'Asado con mandioca', type: 'restaurant', calories: 750, protein: 50, carbs: 40, fat: 40, tags: ['glutenFree', 'lactoseFree', 'redMeat'] },
    { name: 'Chipa (x3)', type: 'kiosk', calories: 400, protein: 12, carbs: 50, fat: 18, tags: ['glutenFree'] },
    { name: 'Sopa paraguaya', type: 'restaurant', calories: 350, protein: 10, carbs: 35, fat: 20, tags: ['glutenFree'] },
    { name: 'Empanadas (x3)', type: 'kiosk', calories: 550, protein: 22, carbs: 45, fat: 30, tags: [] },
    { name: 'Mbejú con cocido', type: 'kiosk', calories: 300, protein: 8, carbs: 35, fat: 15, tags: ['glutenFree'] },
  ],
  UY: [
    { name: 'Chivito al plato', type: 'restaurant', calories: 900, protein: 50, carbs: 40, fat: 55, tags: ['redMeat'] },
    { name: 'Parrillada', type: 'restaurant', calories: 800, protein: 60, carbs: 5, fat: 55, tags: ['glutenFree', 'lactoseFree', 'redMeat'] },
    { name: 'Milanesa con papas fritas', type: 'restaurant', calories: 750, protein: 35, carbs: 50, fat: 40, tags: [] },
    { name: 'Torta frita con mate', type: 'kiosk', calories: 350, protein: 6, carbs: 40, fat: 18, tags: ['lactoseFree'] },
    { name: 'Empanadas (x3)', type: 'kiosk', calories: 550, protein: 22, carbs: 45, fat: 30, tags: [] },
  ],
  CL: [
    { name: 'Cazuela de vacuno', type: 'restaurant', calories: 450, protein: 30, carbs: 35, fat: 18, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Pastel de choclo', type: 'restaurant', calories: 550, protein: 25, carbs: 45, fat: 28, tags: ['glutenFree'] },
    { name: 'Completo (hot dog)', type: 'kiosk', calories: 500, protein: 15, carbs: 45, fat: 28, tags: [] },
    { name: 'Empanada de pino (x2)', type: 'kiosk', calories: 480, protein: 18, carbs: 40, fat: 26, tags: [] },
    { name: 'Ensalada chilena', type: 'restaurant', calories: 200, protein: 5, carbs: 15, fat: 12, tags: ['glutenFree', 'lactoseFree'] },
  ],
  BR: [
    { name: 'Feijoada con arroz', type: 'restaurant', calories: 700, protein: 40, carbs: 50, fat: 30, tags: ['glutenFree', 'lactoseFree', 'pork', 'legumes'] },
    { name: 'Picanha con farofa', type: 'restaurant', calories: 800, protein: 55, carbs: 30, fat: 45, tags: ['glutenFree', 'lactoseFree', 'redMeat'] },
    { name: 'Coxinha (x3)', type: 'kiosk', calories: 500, protein: 20, carbs: 45, fat: 28, tags: [] },
    { name: 'Açaí bowl', type: 'kiosk', calories: 400, protein: 8, carbs: 60, fat: 15, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Pão de queijo (x4)', type: 'kiosk', calories: 320, protein: 10, carbs: 35, fat: 16, tags: ['glutenFree'] },
  ],
  PE: [
    { name: 'Lomo saltado con arroz', type: 'restaurant', calories: 650, protein: 35, carbs: 50, fat: 25, tags: ['glutenFree', 'lactoseFree', 'redMeat'] },
    { name: 'Ceviche de pescado', type: 'restaurant', calories: 300, protein: 30, carbs: 15, fat: 12, tags: ['glutenFree', 'lactoseFree', 'isFish'] },
    { name: 'Pollo a la brasa (1/4)', type: 'restaurant', calories: 550, protein: 40, carbs: 30, fat: 28, tags: ['glutenFree'] },
    { name: 'Papa rellena (x2)', type: 'kiosk', calories: 450, protein: 15, carbs: 50, fat: 22, tags: [] },
    { name: 'Ají de gallina', type: 'restaurant', calories: 500, protein: 28, carbs: 35, fat: 25, tags: ['glutenFree'] },
  ],
  CO: [
    { name: 'Bandeja paisa', type: 'restaurant', calories: 900, protein: 45, carbs: 60, fat: 45, tags: ['glutenFree', 'pork', 'redMeat'] },
    { name: 'Ajiaco bogotano', type: 'restaurant', calories: 450, protein: 25, carbs: 40, fat: 18, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Arepa con queso', type: 'kiosk', calories: 350, protein: 12, carbs: 35, fat: 18, tags: ['glutenFree'] },
    { name: 'Empanadas (x3)', type: 'kiosk', calories: 500, protein: 18, carbs: 45, fat: 28, tags: [] },
    { name: 'Sancocho', type: 'restaurant', calories: 500, protein: 30, carbs: 45, fat: 20, tags: ['glutenFree', 'lactoseFree'] },
  ],
  GLOBAL: [
    { name: 'Ensalada con proteína', type: 'restaurant', calories: 400, protein: 30, carbs: 20, fat: 22, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Sándwich integral', type: 'kiosk', calories: 380, protein: 20, carbs: 40, fat: 14, tags: ['lactoseFree'] },
    { name: 'Bowl de arroz con pollo', type: 'restaurant', calories: 500, protein: 30, carbs: 55, fat: 15, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Fruta y frutos secos', type: 'travel', calories: 250, protein: 6, carbs: 30, fat: 14, tags: ['glutenFree', 'lactoseFree'] },
    { name: 'Yogur con granola', type: 'kiosk', calories: 300, protein: 12, carbs: 40, fat: 10, tags: [] },
  ],
};

// ═══════════════════════════════════════════════
// B2B PRO FEATURES
// ═══════════════════════════════════════════════

// ─── NUTRITIONIST FEATURE FLAGS & LIMITS ───
export const nutritionistFeatureFlags = pgTable("nutritionist_feature_flags", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  nutritionistId: varchar("nutritionist_id").notNull().unique(),
  templates: boolean("templates").notNull().default(true),
  planFromText: boolean("plan_from_text").notNull().default(true),
  planFromVoice: boolean("plan_from_voice").notNull().default(true),
  planFromImage: boolean("plan_from_image").notNull().default(true),
  mealPhoto: boolean("meal_photo").notNull().default(true),
  fridgeScan: boolean("fridge_scan").notNull().default(true),
  csvImport: boolean("csv_import").notNull().default(true),
  analytics: boolean("analytics").notNull().default(true),
  customLogo: boolean("custom_logo").notNull().default(true),
  draftReview: boolean("draft_review").notNull().default(true),
  maxClients: integer("max_clients").notNull().default(30),
  maxRecipes: integer("max_recipes").notNull().default(50),
  maxTemplates: integer("max_templates").notNull().default(5),
  maxPlansPerWeek: integer("max_plans_per_week").notNull().default(10),
  maxMealPhotosPerPatientPerDay: integer("max_meal_photos_per_patient_per_day").notNull().default(5),
  preset: text("preset"),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export type NutritionistFeatureFlags = typeof nutritionistFeatureFlags.$inferSelect;

export const FEATURE_FLAG_PRESETS = {
  STARTER: {
    label: "Starter",
    commercial: true,
    flags: {
      templates: true,
      planFromText: false,
      planFromVoice: false,
      planFromImage: false,
      mealPhoto: false,
      fridgeScan: false,
      csvImport: false,
      analytics: false,
      customLogo: false,
      draftReview: false,
      maxClients: 30,
      maxRecipes: 50,
      maxTemplates: 5,
      maxPlansPerWeek: 10,
      maxMealPhotosPerPatientPerDay: 0,
    },
  },
  PRO: {
    label: "Pro",
    commercial: true,
    flags: {
      templates: true,
      planFromText: true,
      planFromVoice: true,
      planFromImage: false,
      mealPhoto: true,
      fridgeScan: false,
      csvImport: true,
      analytics: true,
      customLogo: true,
      draftReview: true,
      maxClients: 100,
      maxRecipes: 200,
      maxTemplates: 30,
      maxPlansPerWeek: 30,
      maxMealPhotosPerPatientPerDay: 5,
    },
  },
  ENTERPRISE: {
    label: "Enterprise",
    commercial: true,
    flags: {
      templates: true,
      planFromText: true,
      planFromVoice: true,
      planFromImage: true,
      mealPhoto: true,
      fridgeScan: true,
      csvImport: true,
      analytics: true,
      customLogo: true,
      draftReview: true,
      maxClients: 9999,
      maxRecipes: 9999,
      maxTemplates: 999,
      maxPlansPerWeek: 999,
      maxMealPhotosPerPatientPerDay: 99,
    },
  },
  BETA: {
    label: "Beta (interno)",
    commercial: false,
    flags: {
      templates: true,
      planFromText: true,
      planFromVoice: true,
      planFromImage: true,
      mealPhoto: true,
      fridgeScan: true,
      csvImport: true,
      analytics: true,
      customLogo: true,
      draftReview: true,
      maxClients: 9999,
      maxRecipes: 9999,
      maxTemplates: 999,
      maxPlansPerWeek: 999,
      maxMealPhotosPerPatientPerDay: 99,
    },
  },
} as const;

export type FeatureFlagPreset = keyof typeof FEATURE_FLAG_PRESETS;
export const FEATURE_FLAG_PRESET_KEYS = Object.keys(FEATURE_FLAG_PRESETS) as FeatureFlagPreset[];

export const FEATURE_FLAG_LABELS: Record<string, string> = {
  templates: "Plantillas",
  planFromText: "Plan desde texto",
  planFromVoice: "Plan desde voz",
  planFromImage: "Plan desde imagen",
  mealPhoto: "Foto de comida",
  fridgeScan: "Escanear heladera",
  csvImport: "Importar CSV",
  analytics: "Analytics / Reportes",
  customLogo: "Logo personalizado",
  draftReview: "Draft / Supervisión",
};

export const FEATURE_LIMIT_LABELS: Record<string, string> = {
  maxClients: "Pacientes activos",
  maxRecipes: "Recetas privadas",
  maxTemplates: "Plantillas",
  maxPlansPerWeek: "Planes por semana",
  maxMealPhotosPerPatientPerDay: "Fotos por paciente/día",
};

// ─── RECOMMENDATION TEMPLATES ───
export const RECOMMENDATION_TEMPLATES: { key: string; label: string; text: string }[] = [
  { key: "hydration", label: "Hidratación", text: "Tomar al menos 2 litros de agua al día, distribuidos a lo largo de la jornada. Evitar bebidas azucaradas y gaseosas." },
  { key: "meal_timing", label: "Horarios de comida", text: "Respetar los horarios de cada comida. No saltear comidas ni pasar más de 4 horas sin comer. La cena debe ser al menos 2 horas antes de dormir." },
  { key: "portions", label: "Control de porciones", text: "Servir las porciones indicadas en el plan. Utilizar platos más pequeños para controlar las cantidades. Comer despacio y masticar bien." },
  { key: "cooking", label: "Métodos de cocción", text: "Preferir cocciones al horno, vapor, plancha o hervido. Minimizar frituras y rebozados. Usar aceite de oliva en cantidades moderadas." },
  { key: "supplements", label: "Suplementos", text: "Consultar antes de incorporar cualquier suplemento. Los suplementos no reemplazan una alimentación equilibrada." },
  { key: "activity", label: "Actividad física", text: "Complementar el plan con actividad física regular. Al menos 30 minutos de ejercicio moderado, 5 veces por semana." },
  { key: "equivalences", label: "Equivalencias", text: "Las cantidades indicadas son en peso neto (sin cáscara ni hueso). Si no tenés balanza, usá medidas caseras: 1 taza = ~200ml, 1 cucharada = ~15g, palma de la mano = ~100g de carne." },
  { key: "adherence", label: "Adherencia", text: "Si algún día no podés seguir el plan al 100%, no te preocupes. Retomalo en la próxima comida sin compensar. La constancia es más importante que la perfección." },
  { key: "sleep", label: "Descanso", text: "Dormir entre 7 y 8 horas por noche. El descanso adecuado favorece la regulación del apetito y el metabolismo." },
];

// ─── PLAN TEMPLATES ───
export const planTemplates = pgTable("plan_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  coachId: varchar("coach_id").notNull(),
  name: text("name").notNull(),
  description: text("description").default(""),
  macroType: text("macro_type").default("BALANCED"),
  mealsPerDay: integer("meals_per_day").default(3),
  meals: jsonb("meals").$type<PlanMealData[]>().notNull().default([]),
  tags: jsonb("tags").$type<string[]>().default([]),
  isGlobal: boolean("is_global").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  sourceTemplateId: varchar("source_template_id"),
  ownerNutritionistId: varchar("owner_nutritionist_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export const insertPlanTemplateSchema = createInsertSchema(planTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPlanTemplate = z.infer<typeof insertPlanTemplateSchema>;
export type PlanTemplate = typeof planTemplates.$inferSelect;

export const templateAssignments = pgTable("template_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").notNull(),
  nutritionistId: varchar("nutritionist_id").notNull(),
  assignedByAdminId: varchar("assigned_by_admin_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
export type TemplateAssignment = typeof templateAssignments.$inferSelect;

// ─── COACH NOTES (workflow actions on clients) ───
export const coachNotes = pgTable("coach_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  coachId: varchar("coach_id").notNull(),
  clientId: varchar("client_id").notNull(),
  type: text("type").notNull().default("note"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertCoachNoteSchema = createInsertSchema(coachNotes).omit({ id: true, createdAt: true });
export type InsertCoachNote = z.infer<typeof insertCoachNoteSchema>;
export type CoachNote = typeof coachNotes.$inferSelect;

// ─── ALERTS / TRIGGERS ───
export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  coachId: varchar("coach_id").notNull(),
  clientId: varchar("client_id").notNull(),
  type: text("type").notNull(),
  severity: text("severity").notNull().default("warning"),
  title: text("title").notNull(),
  message: text("message").notNull(),
  resolved: boolean("resolved").default(false),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertAlertSchema = createInsertSchema(alerts).omit({ id: true, createdAt: true, resolvedAt: true });
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alerts.$inferSelect;

// ─── REVIEW TASKS ───
export const reviewTasks = pgTable("review_tasks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type").notNull().default("PLAN_REVIEW"),
  planId: varchar("plan_id").notNull(),
  clientId: varchar("client_id").notNull(),
  nutritionistId: varchar("nutritionist_id").notNull(),
  status: text("status").notNull().default("UNREAD"),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertReviewTaskSchema = createInsertSchema(reviewTasks).omit({ id: true, createdAt: true });
export type InsertReviewTask = z.infer<typeof insertReviewTaskSchema>;
export type ReviewTask = typeof reviewTasks.$inferSelect;
export type ReviewTaskStatus = "UNREAD" | "READ" | "DONE";

// ─── APP CONFIG (global settings) ───
export const appConfig = pgTable("app_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export type AppConfig = typeof appConfig.$inferSelect;

export const DEFAULT_UNVERIFIED_ACCESS_HOURS = 24;

export const ALERT_TYPES: Record<string, { label: string; icon: string; color: string }> = {
  low_compliance: { label: "Baja adherencia", icon: "trending-down", color: "red" },
  missed_checkin: { label: "Sin check-in reciente", icon: "calendar-x", color: "amber" },
  weight_spike: { label: "Cambio de peso", icon: "scale", color: "orange" },
  no_plan: { label: "Sin plan activo", icon: "file-x", color: "gray" },
  streak_broken: { label: "Racha rota", icon: "flame-off", color: "red" },
  high_dislike: { label: "Muchas comidas rechazadas", icon: "thumbs-down", color: "amber" },
  goal_reached: { label: "Objetivo alcanzado", icon: "trophy", color: "green" },
};

export const RISK_LEVELS = {
  LOW: { label: "Bajo", color: "green" },
  MEDIUM: { label: "Medio", color: "amber" },
  HIGH: { label: "Alto", color: "red" },
} as const;

export const NOTE_TYPES: Record<string, string> = {
  note: "Nota",
  call: "Llamada",
  followup: "Seguimiento",
  milestone: "Hito",
  adjustment: "Ajuste",
};

// ─── GAMIFICATION: ACHIEVEMENTS ───
export const achievements = pgTable("achievements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull().default("trophy"),
  category: text("category").notNull().default("general"),
  threshold: integer("threshold").default(1),
  xpReward: integer("xp_reward").default(50),
});
export const insertAchievementSchema = createInsertSchema(achievements).omit({ id: true });
export type InsertAchievement = z.infer<typeof insertAchievementSchema>;
export type Achievement = typeof achievements.$inferSelect;

export const userAchievements = pgTable("user_achievements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  achievementId: varchar("achievement_id").notNull(),
  unlockedAt: timestamp("unlocked_at").defaultNow(),
});
export type UserAchievement = typeof userAchievements.$inferSelect;

// ─── GAMIFICATION: CHALLENGES ───
export const CHALLENGE_RULE_TYPES = [
  "adherence_pct",
  "meals_completed",
  "max_substitutions",
  "max_dislikes",
  "checkins_completed",
  "macros_within_pct",
  "shopping_list_pct",
  "max_away_events",
] as const;
export type ChallengeRuleType = typeof CHALLENGE_RULE_TYPES[number];

export const CHALLENGE_RULE_LABELS: Record<ChallengeRuleType, string> = {
  adherence_pct: "Adherencia >= X%",
  meals_completed: "Comidas completadas >= N",
  max_substitutions: "Sustituciones <= K",
  max_dislikes: "Dislikes <= K",
  checkins_completed: "Check-ins completados >= N",
  macros_within_pct: "Macros dentro de +/-X%",
  shopping_list_pct: "Lista de compras >= X%",
  max_away_events: "Fuera de casa <= K veces",
};

export const challenges = pgTable("challenges", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdBy: varchar("created_by").notNull(),
  name: text("name").notNull(),
  description: text("description").default(""),
  audience: text("audience").notNull().default("all"),
  audienceUserIds: jsonb("audience_user_ids").$type<string[]>().default([]),
  durationDays: integer("duration_days").notNull().default(7),
  xpReward: integer("xp_reward").default(100),
  badgeAchievementId: varchar("badge_achievement_id"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").defaultNow(),
});
export const insertChallengeSchema = createInsertSchema(challenges).omit({ id: true, createdAt: true });
export type InsertChallenge = z.infer<typeof insertChallengeSchema>;
export type Challenge = typeof challenges.$inferSelect;

export const challengeRules = pgTable("challenge_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  challengeId: varchar("challenge_id").notNull(),
  ruleType: text("rule_type").notNull(),
  operator: text("operator").notNull().default(">="),
  value: integer("value").notNull(),
  durationDays: integer("duration_days"),
});
export const insertChallengeRuleSchema = createInsertSchema(challengeRules).omit({ id: true });
export type InsertChallengeRule = z.infer<typeof insertChallengeRuleSchema>;
export type ChallengeRule = typeof challengeRules.$inferSelect;

export const challengeAssignments = pgTable("challenge_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  challengeId: varchar("challenge_id").notNull(),
  userId: varchar("user_id").notNull(),
  status: text("status").notNull().default("active"),
  progressJson: jsonb("progress_json").$type<Record<string, any>>().default({}),
  startedAt: timestamp("started_at").defaultNow(),
  endsAt: timestamp("ends_at"),
  completedAt: timestamp("completed_at"),
});
export const insertChallengeAssignmentSchema = createInsertSchema(challengeAssignments).omit({ id: true, completedAt: true });
export type InsertChallengeAssignment = z.infer<typeof insertChallengeAssignmentSchema>;
export type ChallengeAssignment = typeof challengeAssignments.$inferSelect;

// ─── XP CONFIG ───
export const XP_ACTIONS: Record<string, { xp: number; label: string }> = {
  meal_completed: { xp: 10, label: "Comida completada" },
  day_adherence_80: { xp: 25, label: "Día con adherencia >80%" },
  week_streak: { xp: 50, label: "Semana completa de racha" },
  checkin_logged: { xp: 15, label: "Check-in registrado" },
  shopping_list_done: { xp: 20, label: "Lista de compras completada" },
  feedback_given: { xp: 5, label: "Feedback de comida" },
  profile_completed: { xp: 30, label: "Perfil completado" },
  challenge_completed: { xp: 0, label: "Reto completado" },
};

export const LEVEL_THRESHOLDS = [
  0, 100, 250, 500, 850, 1300, 1900, 2600, 3500, 4600, 6000, 7800, 10000,
];

export function getLevelForXp(xp: number): { level: number; currentXp: number; nextThreshold: number; progress: number } {
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_THRESHOLDS[i]) level = i + 1;
    else break;
  }
  const currentThreshold = LEVEL_THRESHOLDS[level - 1] || 0;
  const nextThreshold = LEVEL_THRESHOLDS[level] || LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  const progress = nextThreshold > currentThreshold ? ((xp - currentThreshold) / (nextThreshold - currentThreshold)) * 100 : 100;
  return { level, currentXp: xp, nextThreshold, progress };
}

// ─── TASK EVENTS (nutritionist scheduled tasks) ───
export const TASK_EVENT_TYPES = ["FOLLOW_UP", "CALL", "ADJUSTMENT"] as const;
export type TaskEventType = (typeof TASK_EVENT_TYPES)[number];

export const TASK_EVENT_STATUSES = ["SCHEDULED", "DONE", "CANCELLED"] as const;
export type TaskEventStatus = (typeof TASK_EVENT_STATUSES)[number];

export const taskEvents = pgTable("task_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  clientId: varchar("client_id").notNull(),
  nutritionistId: varchar("nutritionist_id").notNull(),
  type: text("type").notNull().$type<TaskEventType>(),
  status: text("status").notNull().default("SCHEDULED").$type<TaskEventStatus>(),
  scheduledAt: timestamp("scheduled_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  notes: text("notes"),
}, (table) => [
  index("idx_task_events_nutritionist_scheduled").on(table.nutritionistId, table.scheduledAt),
  index("idx_task_events_nutritionist_status").on(table.nutritionistId, table.status),
]);

export const insertTaskEventSchema = createInsertSchema(taskEvents).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTaskEvent = z.infer<typeof insertTaskEventSchema>;
export type TaskEvent = typeof taskEvents.$inferSelect;

export const ACHIEVEMENT_CATALOG = [
  { key: "streak_7", name: "7 días seguidos", description: "Completa todas las comidas 7 días consecutivos", icon: "flame", category: "streak", threshold: 7, xpReward: 100 },
  { key: "streak_30", name: "30 días seguidos", description: "Racha de 30 días de adherencia perfecta", icon: "flame", category: "streak", threshold: 30, xpReward: 300 },
  { key: "meals_100", name: "100 comidas completadas", description: "Has completado 100 comidas registradas", icon: "utensils", category: "meals", threshold: 100, xpReward: 200 },
  { key: "meals_500", name: "500 comidas completadas", description: "Has completado 500 comidas registradas", icon: "utensils", category: "meals", threshold: 500, xpReward: 500 },
  { key: "first_substitution", name: "Primera sustitución", description: "Realizaste tu primera sustitución de comida", icon: "repeat", category: "meals", threshold: 1, xpReward: 25 },
  { key: "rare_free_week", name: "Semana sin raros", description: "Una semana sin ingredientes de disponibilidad rara", icon: "leaf", category: "nutrition", threshold: 1, xpReward: 75 },
  { key: "macros_consistent_5", name: "Consistencia macros 5 días", description: "Macros dentro del +/-10% por 5 días", icon: "target", category: "nutrition", threshold: 5, xpReward: 150 },
  { key: "first_checkin", name: "Primer check-in", description: "Registraste tu primer check-in corporal", icon: "scale", category: "body", threshold: 1, xpReward: 25 },
  { key: "checkins_10", name: "10 check-ins", description: "Has registrado 10 check-ins de evolución", icon: "scale", category: "body", threshold: 10, xpReward: 100 },
  { key: "water_champion", name: "Campeón del agua", description: "Alcanzaste tu meta de agua 7 días seguidos", icon: "droplets", category: "habits", threshold: 7, xpReward: 75 },
  { key: "profile_complete", name: "Perfil completo", description: "Completaste todos los datos de tu perfil", icon: "user-check", category: "general", threshold: 1, xpReward: 30 },
  { key: "first_plan", name: "Primer plan", description: "Generaste tu primer plan nutricional", icon: "calendar", category: "general", threshold: 1, xpReward: 25 },
  { key: "level_5", name: "Nivel 5", description: "Alcanzaste el nivel 5", icon: "star", category: "xp", threshold: 5, xpReward: 100 },
  { key: "level_10", name: "Nivel 10", description: "Alcanzaste el nivel 10", icon: "crown", category: "xp", threshold: 10, xpReward: 250 },
  { key: "challenge_first", name: "Primer reto completado", description: "Completaste tu primer reto", icon: "flag", category: "challenges", threshold: 1, xpReward: 50 },
];
