import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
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
}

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
