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
};

export const RECIPE_TAG_KEYS = Object.keys(RECIPE_TAG_LABELS) as Array<keyof typeof RECIPE_TAG_LABELS>;

export interface RecipeTags {
  glutenFree?: boolean;
  lactoseFree?: boolean;
  isFish?: boolean;
  isSeafood?: boolean;
  notForDiverticulosis?: boolean;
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
