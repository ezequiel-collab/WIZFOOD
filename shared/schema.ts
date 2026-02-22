import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, timestamp, boolean, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ─── USERS ───
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  password: text("password").notNull(),
  role: text("role").notNull().default("B2C"), // B2C | B2B
  coachId: varchar("coach_id"),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ─── COUNTRIES ───
export const COUNTRY_OPTIONS: { code: string; label: string; flag: string }[] = [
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
  redMeat?: boolean;
  legumes?: boolean;
  spicy?: boolean;
  hasMate?: boolean;
  isKosher?: boolean;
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
}

export const MICRONUTRIENT_LABELS: Record<keyof RecipeMicronutrients, { label: string; unit: string }> = {
  fiber: { label: "Fibra", unit: "g" },
  iron: { label: "Hierro", unit: "mg" },
  calcium: { label: "Calcio", unit: "mg" },
  vitD: { label: "Vitamina D", unit: "µg" },
  vitB12: { label: "Vitamina B12", unit: "µg" },
  zinc: { label: "Zinc", unit: "mg" },
  magnesium: { label: "Magnesio", unit: "mg" },
  potassium: { label: "Potasio", unit: "mg" },
  sodium: { label: "Sodio", unit: "mg" },
  omega3: { label: "Omega-3", unit: "g" },
};

export const MICRONUTRIENT_KEYS = Object.keys(MICRONUTRIENT_LABELS) as Array<keyof RecipeMicronutrients>;

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  availability?: 'common' | 'medium' | 'rare';
}

export const recipes = pgTable("recipes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  calories: integer("calories").notNull().default(0),
  protein: integer("protein").notNull().default(0),
  carbs: integer("carbs").notNull().default(0),
  fat: integer("fat").notNull().default(0),
  macroType: text("macro_type").notNull().default("BALANCED"),
  image: text("image"),
  createdBy: varchar("created_by"),
  tags: jsonb("tags").$type<RecipeTags>().default({}),
  micronutrients: jsonb("micronutrients").$type<RecipeMicronutrients>().default({}),
  ingredients: jsonb("ingredients").$type<RecipeIngredient[]>().default([]),
  country: text("country"),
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

// ─── PLANS ───
export const plans = pgTable("plans", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("DRAFT"), // DRAFT | PUBLISHED
  macroType: text("macro_type"),
  createdAt: timestamp("created_at").defaultNow(),
});
export type Plan = typeof plans.$inferSelect;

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
  type: string; // Desayuno, Almuerzo, Cena
  recipeId: string;
  originalRecipeId?: string;
  substitutedAt?: string;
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
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export const insertPlanTemplateSchema = createInsertSchema(planTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPlanTemplate = z.infer<typeof insertPlanTemplateSchema>;
export type PlanTemplate = typeof planTemplates.$inferSelect;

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
