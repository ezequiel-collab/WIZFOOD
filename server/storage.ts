import { db } from "./db";
import { eq, and, inArray, not, desc, gte, lte, ilike, or, sql, type SQL } from "drizzle-orm";

export function normalizeRecipeName(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}
import {
  users, profiles, foodGroups, conditions,
  recipes, recipeFoodGroups, recipeConditions,
  plans, planVersions, checkIns, passwordResetTokens,
  mealTracking, shoppingListItems, userSettings, waterTracking, awayEvents,
  planTemplates, templateAssignments, coachNotes, alerts, reviewTasks, appConfig,
  achievements, userAchievements, challenges, challengeRules, challengeAssignments,
  taskEvents, weeklyCheckins, planAdjustments, invitations,
  ingredientCatalog,
  nutritionistFeatureFlags, loginLogs,
  FEATURE_FLAG_PRESETS, type FeatureFlagPreset,
  type User, type InsertUser, type Profile, type InsertProfile,
  type Invitation,
  type Recipe, type Plan, type PlanVersion, type PlanMealData,
  type CheckIn, type InsertCheckIn,
  type MealTracking, type InsertMealTracking,
  type PasswordResetToken, type RecipeMicronutrients,
  type ShoppingListItem, type UserSettings, type WaterTracking,
  type AwayEvent, type MealScheduleEntry,
  type PlanTemplate, type InsertPlanTemplate, type TemplateAssignment,
  type CoachNote, type InsertCoachNote,
  type Alert, type InsertAlert,
  type Achievement, type InsertAchievement,
  type UserAchievement,
  type Challenge, type InsertChallenge,
  type ChallengeRule, type InsertChallengeRule,
  type ChallengeAssignment, type InsertChallengeAssignment,
  type ReviewTask, type InsertReviewTask,
  type AppConfig, DEFAULT_UNVERIFIED_ACCESS_HOURS,
  type TaskEvent, type InsertTaskEvent, type TaskEventType, type TaskEventStatus,
  type WeeklyCheckin, type InsertWeeklyCheckin, type PlanAdjustment,
  type IngredientCatalogEntry,
  type NutritionistFeatureFlags,
  photoMealLogs, type PhotoMealLog, type InsertPhotoMealLog,
} from "@shared/schema";

// ─── USERS ───
export async function getUserById(id: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user;
}

export async function getUserByEmail(email: string): Promise<User | undefined> {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  return user;
}

export async function createUser(data: InsertUser): Promise<User> {
  const [user] = await db.insert(users).values(data).returning();
  return user;
}

export async function getUsersByCoach(coachId: string): Promise<User[]> {
  return db.select().from(users).where(eq(users.coachId, coachId));
}

export async function getOrphanedB2CClients(): Promise<User[]> {
  const allB2C = await db.select().from(users).where(eq(users.role, "B2C"));
  const orphaned: User[] = [];
  for (const client of allB2C) {
    if (!client.coachId) {
      orphaned.push(client);
      continue;
    }
    const coach = await getUserById(client.coachId);
    if (!coach || coach.role !== "B2B") {
      orphaned.push(client);
    }
  }
  return orphaned;
}

export async function reassignClient(clientId: string, newCoachId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({ coachId: newCoachId }).where(eq(users.id, clientId)).returning();
  return user;
}

export async function isValidCoach(coachId: string | null | undefined): Promise<boolean> {
  if (!coachId) return false;
  const coach = await getUserById(coachId);
  return !!(coach && coach.role === "B2B");
}

export async function searchClients(query: string): Promise<User[]> {
  const q = `%${query}%`;
  return db.select().from(users)
    .where(and(
      eq(users.role, "B2C"),
      or(ilike(users.email, q), ilike(users.name, q))
    ))
    .limit(50);
}

export async function revokeStaffVerification(userId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    staffVerified: false,
    staffVerifiedAt: null,
    staffVerifiedByUserId: null,
  }).where(eq(users.id, userId)).returning();
  return user;
}

export async function listVerifiedB2BUsers(): Promise<User[]> {
  return db.select().from(users).where(and(eq(users.role, "B2B"), eq(users.adminVerified, true)));
}

export async function getAdminUsers(): Promise<User[]> {
  return db.select().from(users).where(eq(users.role, "ADMIN"));
}

export async function updateUser(id: string, data: { name?: string; email?: string; password?: string; pendingAdminAcceptance?: boolean; adminVerified?: boolean; coachId?: string | null; logoUrl?: string | null }): Promise<User | undefined> {
  const setData: any = { ...data };
  if (data.password) {
    setData.passwordChangedAt = new Date();
  }
  const [updated] = await db.update(users).set(setData).where(eq(users.id, id)).returning();
  return updated;
}

// ─── PROFILES ───
export async function getProfileByUserId(userId: string): Promise<Profile | undefined> {
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return profile;
}

export async function upsertProfile(data: InsertProfile): Promise<Profile> {
  const existing = await getProfileByUserId(data.userId);
  if (existing) {
    const [updated] = await db.update(profiles).set(data).where(eq(profiles.userId, data.userId)).returning();
    return updated;
  }
  const [created] = await db.insert(profiles).values(data).returning();
  return created;
}

export async function updateProfileTargets(userId: string, data: {
  computedBmr?: number;
  computedTdee?: number;
  lastTargetKcal?: number;
  lastMacros?: { proteinG: number; carbsG: number; fatG: number };
}): Promise<void> {
  const setData: any = {};
  if (data.computedBmr !== undefined) setData.computedBmr = data.computedBmr;
  if (data.computedTdee !== undefined) setData.computedTdee = data.computedTdee;
  if (data.lastTargetKcal !== undefined) setData.lastTargetKcal = data.lastTargetKcal;
  if (data.lastMacros !== undefined) setData.lastMacros = data.lastMacros;
  if (Object.keys(setData).length > 0) {
    await db.update(profiles).set(setData).where(eq(profiles.userId, userId));
  }
}

// ─── FOOD GROUPS ───
export async function getAllFoodGroups() {
  return db.select().from(foodGroups);
}

export async function upsertFoodGroup(name: string) {
  const existing = await db.select().from(foodGroups).where(eq(foodGroups.name, name));
  if (existing.length > 0) return existing[0];
  const [created] = await db.insert(foodGroups).values({ name }).returning();
  return created;
}

// ─── CONDITIONS ───
export async function getAllConditions() {
  return db.select().from(conditions);
}

export async function upsertCondition(name: string) {
  const existing = await db.select().from(conditions).where(eq(conditions.name, name));
  if (existing.length > 0) return existing[0];
  const [created] = await db.insert(conditions).values({ name }).returning();
  return created;
}

// ─── RECIPES ───
export async function getAllRecipes() {
  const allRecipes = await db.select().from(recipes);
  const allRfg = await db.select().from(recipeFoodGroups);
  const allRc = await db.select().from(recipeConditions);

  return allRecipes.map(r => ({
    ...r,
    foodGroupIds: allRfg.filter(fg => fg.recipeId === r.id).map(fg => fg.foodGroupId),
    contraindicatedConditionIds: allRc.filter(rc => rc.recipeId === r.id).map(rc => rc.conditionId),
  }));
}

export async function getRecipesForNutritionist(nutritionistId: string) {
  const allRecipes = await db.select().from(recipes).where(
    or(
      eq(recipes.ownerNutritionistId, nutritionistId),
      eq(recipes.isGlobal, true)
    )
  );
  const allRfg = await db.select().from(recipeFoodGroups);
  const allRc = await db.select().from(recipeConditions);

  return allRecipes.map(r => ({
    ...r,
    foodGroupIds: allRfg.filter(fg => fg.recipeId === r.id).map(fg => fg.foodGroupId),
    contraindicatedConditionIds: allRc.filter(rc => rc.recipeId === r.id).map(rc => rc.conditionId),
  }));
}

export async function getRecipesForPatient(coachId: string | null) {
  const whereClause = coachId
    ? and(eq(recipes.active, true), or(eq(recipes.ownerNutritionistId, coachId), eq(recipes.isGlobal, true)))
    : and(eq(recipes.active, true), eq(recipes.isGlobal, true));
  const allRecipes = await db.select().from(recipes).where(whereClause!);
  const allRfg = await db.select().from(recipeFoodGroups);
  const allRc = await db.select().from(recipeConditions);

  return allRecipes.map(r => ({
    ...r,
    foodGroupIds: allRfg.filter(fg => fg.recipeId === r.id).map(fg => fg.foodGroupId),
    contraindicatedConditionIds: allRc.filter(rc => rc.recipeId === r.id).map(rc => rc.conditionId),
  }));
}

export async function getRecipeById(id: string) {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, id));
  if (!recipe) return undefined;
  const rfg = await db.select().from(recipeFoodGroups).where(eq(recipeFoodGroups.recipeId, id));
  const rc = await db.select().from(recipeConditions).where(eq(recipeConditions.recipeId, id));
  return {
    ...recipe,
    foodGroupIds: rfg.map(fg => fg.foodGroupId),
    contraindicatedConditionIds: rc.map(c => c.conditionId),
  };
}

export async function createRecipe(data: {
  name: string; description: string; calories: number; protein: number;
  carbs: number; fat: number; macroType: string; image?: string;
  foodGroupIds: string[]; contraindicatedConditionIds: string[]; createdBy?: string;
  ownerNutritionistId?: string | null;
  isGlobal?: boolean;
  createdByRole?: string | null;
  tags?: Record<string, boolean>;
  micronutrients?: RecipeMicronutrients;
  country?: string | null;
  ingredients?: any[];
  servingGrams?: number;
  nutriSource?: string | null;
  dataComplete?: boolean;
  steps?: string[];
  prepTimeMin?: number | null;
  difficulty?: string | null;
  batchCookingNotes?: string | null;
  localReplacements?: any[];
  pathologyChecks?: Record<string, boolean>;
  mealSlot?: string | null;
}) {
  const [recipe] = await db.insert(recipes).values({
    name: data.name, description: data.description,
    nameNormalized: normalizeRecipeName(data.name),
    calories: data.calories, protein: data.protein,
    carbs: data.carbs, fat: data.fat,
    macroType: data.macroType, image: data.image || null,
    createdBy: data.createdBy || null,
    ownerNutritionistId: data.ownerNutritionistId || null,
    isGlobal: data.isGlobal ?? false,
    createdByRole: data.createdByRole || null,
    tags: data.tags || {},
    micronutrients: data.micronutrients || {},
    country: data.country || null,
    ingredients: data.ingredients || [],
    servingGrams: data.servingGrams || 100,
    nutriSource: data.nutriSource || null,
    dataComplete: data.dataComplete ?? false,
    steps: data.steps || [],
    prepTimeMin: data.prepTimeMin ?? null,
    difficulty: (data.difficulty as any) ?? null,
    batchCookingNotes: data.batchCookingNotes || null,
    localReplacements: data.localReplacements || [],
    pathologyChecks: data.pathologyChecks || {},
    mealSlot: (data.mealSlot as any) ?? null,
  }).returning();

  if (data.foodGroupIds.length > 0) {
    await db.insert(recipeFoodGroups).values(
      data.foodGroupIds.map(fgId => ({ recipeId: recipe.id, foodGroupId: fgId }))
    );
  }
  if (data.contraindicatedConditionIds.length > 0) {
    await db.insert(recipeConditions).values(
      data.contraindicatedConditionIds.map(cId => ({ recipeId: recipe.id, conditionId: cId }))
    );
  }
  return getRecipeById(recipe.id);
}

export async function updateRecipe(id: string, data: {
  name: string; description: string; calories: number; protein: number;
  carbs: number; fat: number; macroType: string; image?: string;
  foodGroupIds: string[]; contraindicatedConditionIds: string[];
  tags?: Record<string, boolean>;
  micronutrients?: RecipeMicronutrients;
  country?: string | null;
  ingredients?: any[];
  servingGrams?: number;
  nutriSource?: string | null;
  dataComplete?: boolean;
  steps?: string[];
  prepTimeMin?: number | null;
  difficulty?: string | null;
  batchCookingNotes?: string | null;
  localReplacements?: any[];
  pathologyChecks?: Record<string, boolean>;
  mealSlot?: string | null;
}) {
  await db.update(recipes).set({
    name: data.name, description: data.description,
    nameNormalized: normalizeRecipeName(data.name),
    calories: data.calories, protein: data.protein,
    carbs: data.carbs, fat: data.fat,
    macroType: data.macroType,
    ...(data.image !== undefined ? { image: data.image || null } : {}),
    tags: data.tags || {},
    micronutrients: data.micronutrients || {},
    country: data.country !== undefined ? (data.country || null) : undefined,
    ingredients: data.ingredients || [],
    servingGrams: data.servingGrams || 100,
    nutriSource: data.nutriSource || null,
    dataComplete: data.dataComplete ?? false,
    steps: data.steps || [],
    prepTimeMin: data.prepTimeMin ?? null,
    difficulty: (data.difficulty as any) ?? null,
    batchCookingNotes: data.batchCookingNotes || null,
    localReplacements: data.localReplacements || [],
    pathologyChecks: data.pathologyChecks || {},
    mealSlot: (data.mealSlot as any) ?? null,
  }).where(eq(recipes.id, id));

  await db.delete(recipeFoodGroups).where(eq(recipeFoodGroups.recipeId, id));
  await db.delete(recipeConditions).where(eq(recipeConditions.recipeId, id));

  if (data.foodGroupIds.length > 0) {
    await db.insert(recipeFoodGroups).values(
      data.foodGroupIds.map(fgId => ({ recipeId: id, foodGroupId: fgId }))
    );
  }
  if (data.contraindicatedConditionIds.length > 0) {
    await db.insert(recipeConditions).values(
      data.contraindicatedConditionIds.map(cId => ({ recipeId: id, conditionId: cId }))
    );
  }
  return getRecipeById(id);
}

export async function updateRecipeIngredients(id: string, ingredients: any[]) {
  await db.update(recipes).set({ ingredients }).where(eq(recipes.id, id));
}

export async function updateRecipeImage(id: string, image: string) {
  await db.update(recipes).set({ image }).where(eq(recipes.id, id));
  return getRecipeById(id);
}

export async function findRecipesBySimilarity(
  query: string,
  opts: { country?: string | null; mealSlot?: string | null; nutritionistId?: string | null; limit?: number }
): Promise<Array<{ id: string; name: string; score: number; calories: number; macroType: string; mealSlot: string | null }>> {
  const normalized = normalizeRecipeName(query);
  if (!normalized) return [];

  const countryFilter = opts.country
    ? sql`AND (r.country IS NULL OR r.country = 'GLOBAL' OR r.country = ${opts.country})`
    : sql``;

  const scopeFilter = opts.nutritionistId
    ? sql`AND (r.is_global = true OR r.owner_nutritionist_id = ${opts.nutritionistId})`
    : sql`AND r.is_global = true`;

  const mealSlotFilter = opts.mealSlot
    ? sql`AND (r.meal_slot IS NULL OR r.meal_slot = ${opts.mealSlot})`
    : sql``;

  const lim = opts.limit || 3;

  try {
    const result = await db.execute(sql`
      SELECT r.id, r.name, r.calories, r.macro_type AS "macroType", r.meal_slot AS "mealSlot",
             similarity(r.name_normalized, ${normalized}) AS score
      FROM recipes r
      WHERE r.name_normalized IS NOT NULL
        AND similarity(r.name_normalized, ${normalized}) >= 0.15
        ${countryFilter}
        ${scopeFilter}
        ${mealSlotFilter}
      ORDER BY score DESC
      LIMIT ${lim}
    `);

    return (result.rows as any[]).map(row => ({
      id: row.id,
      name: row.name,
      score: parseFloat(Number(row.score).toFixed(2)),
      calories: row.calories,
      macroType: row.macroType,
      mealSlot: row.mealSlot,
    }));
  } catch {
    const ilike = `%${normalized}%`;
    const fallback = await db.execute(sql`
      SELECT r.id, r.name, r.calories, r.macro_type AS "macroType", r.meal_slot AS "mealSlot",
             1.0 AS score
      FROM recipes r
      WHERE r.name_normalized IS NOT NULL
        AND r.name_normalized ILIKE ${ilike}
        ${countryFilter}
        ${scopeFilter}
        ${mealSlotFilter}
      ORDER BY r.name
      LIMIT ${lim}
    `);

    return (fallback.rows as any[]).map(row => ({
      id: row.id,
      name: row.name,
      score: 0.7,
      calories: row.calories,
      macroType: row.macroType,
      mealSlot: row.mealSlot,
    }));
  }
}

export async function deleteRecipe(id: string) {
  await db.delete(recipeFoodGroups).where(eq(recipeFoodGroups.recipeId, id));
  await db.delete(recipeConditions).where(eq(recipeConditions.recipeId, id));
  await db.delete(recipes).where(eq(recipes.id, id));
}

// ─── PLANS ───
export async function createPlan(data: {
  userId: string; name: string; macroType?: string; meals: PlanMealData[];
  targetKcal?: number; targetProteinG?: number; targetCarbsG?: number; targetFatG?: number;
  kcalTolerancePct?: number; proteinTolerancePct?: number; carbTolerancePct?: number; fatTolerancePct?: number;
}): Promise<Plan> {
  const [plan] = await db.insert(plans).values({
    userId: data.userId, name: data.name,
    macroType: data.macroType || null, status: "DRAFT",
    targetKcal: data.targetKcal ?? null,
    targetProteinG: data.targetProteinG ?? null,
    targetCarbsG: data.targetCarbsG ?? null,
    targetFatG: data.targetFatG ?? null,
    kcalTolerancePct: data.kcalTolerancePct ?? 7,
    proteinTolerancePct: data.proteinTolerancePct ?? 10,
    carbTolerancePct: data.carbTolerancePct ?? 15,
    fatTolerancePct: data.fatTolerancePct ?? 15,
  }).returning();

  await db.insert(planVersions).values({
    planId: plan.id, version: 1, meals: data.meals,
  });

  return plan;
}

export async function getPlansByUser(userId: string) {
  return db.select().from(plans).where(eq(plans.userId, userId));
}

export async function countPlansToday(userId: string): Promise<number> {
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const rows = await db.select().from(plans)
    .where(and(eq(plans.userId, userId), gte(plans.createdAt, todayStart)));
  return rows.length;
}

export async function countTotalPlansByUser(userId: string): Promise<number> {
  const rows = await db.select().from(plans).where(eq(plans.userId, userId));
  return rows.length;
}

export async function countPlansInLastDays(userId: string, days: number): Promise<number> {
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  const rows = await db.select().from(plans)
    .where(and(eq(plans.userId, userId), gte(plans.createdAt, since)));
  return rows.length;
}

export async function isFirstDayUser(userId: string): Promise<boolean> {
  const user = await getUserById(userId);
  if (!user?.createdAt) return true;
  const now = new Date();
  const userCreatedDay = new Date(user.createdAt);
  userCreatedDay.setUTCHours(0, 0, 0, 0);
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  return userCreatedDay.getTime() === todayStart.getTime();
}

export async function getPlanById(id: string) {
  const [plan] = await db.select().from(plans).where(eq(plans.id, id));
  if (!plan) return undefined;
  const versions = await db.select().from(planVersions).where(eq(planVersions.planId, id));
  return { ...plan, versions };
}

export async function publishPlan(id: string) {
  const [updated] = await db.update(plans).set({ status: "PUBLISHED" }).where(eq(plans.id, id)).returning();
  return updated;
}

export async function createPlanVersion(planId: string, meals: PlanMealData[]) {
  const existing = await db.select().from(planVersions).where(eq(planVersions.planId, planId));
  const nextVersion = existing.length + 1;
  const [version] = await db.insert(planVersions).values({
    planId, version: nextVersion, meals,
  }).returning();
  return version;
}

export async function getLatestPlanVersion(planId: string): Promise<PlanVersion | undefined> {
  const versions = await db.select().from(planVersions).where(eq(planVersions.planId, planId));
  if (versions.length === 0) return undefined;
  return versions.sort((a, b) => b.version - a.version)[0];
}

export async function getPlanVersions(planId: string) {
  return db.select().from(planVersions).where(eq(planVersions.planId, planId));
}

// ─── MEAL TRACKING ───
export async function getMealTrackingForPlan(planId: string, userId: string): Promise<MealTracking[]> {
  return db.select().from(mealTracking)
    .where(and(eq(mealTracking.planId, planId), eq(mealTracking.userId, userId)));
}

export async function upsertMealTracking(data: {
  planId: string; userId: string; day: number; mealType: string;
  completed?: boolean; gramsConsumed?: number | null; feedback?: string | null;
  portionUnit?: string | null; portionQty?: number | null;
}): Promise<MealTracking> {
  const existing = await db.select().from(mealTracking)
    .where(and(
      eq(mealTracking.planId, data.planId),
      eq(mealTracking.userId, data.userId),
      eq(mealTracking.day, data.day),
      eq(mealTracking.mealType, data.mealType),
    ));

  if (existing.length > 0) {
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (data.completed !== undefined) updates.completed = data.completed;
    if (data.gramsConsumed !== undefined) updates.gramsConsumed = data.gramsConsumed;
    if (data.feedback !== undefined) updates.feedback = data.feedback;
    if (data.portionUnit !== undefined) updates.portionUnit = data.portionUnit;
    if (data.portionQty !== undefined) updates.portionQty = data.portionQty;
    const [updated] = await db.update(mealTracking).set(updates)
      .where(eq(mealTracking.id, existing[0].id)).returning();
    return updated;
  }

  const [created] = await db.insert(mealTracking).values({
    planId: data.planId,
    userId: data.userId,
    day: data.day,
    mealType: data.mealType,
    completed: data.completed ?? false,
    gramsConsumed: data.gramsConsumed ?? null,
    feedback: data.feedback ?? null,
    portionUnit: data.portionUnit ?? null,
    portionQty: data.portionQty ?? null,
  }).returning();
  return created;
}

export async function substituteMeal(planId: string, day: number, mealType: string, newRecipeId: string, oldRecipeId: string): Promise<PlanVersion | undefined> {
  const latestVersion = await getLatestPlanVersion(planId);
  if (!latestVersion) return undefined;

  const meals = (latestVersion.meals as PlanMealData[]).map(m => {
    if (m.day === day && m.type === mealType && m.recipeId === oldRecipeId) {
      return {
        ...m,
        recipeId: newRecipeId,
        originalRecipeId: m.originalRecipeId || oldRecipeId,
        substitutedAt: new Date().toISOString(),
      };
    }
    return m;
  });

  return createPlanVersion(planId, meals);
}

// ─── CHECK-INS ───
export async function getCheckInsByUser(userId: string): Promise<CheckIn[]> {
  return db.select().from(checkIns).where(eq(checkIns.userId, userId));
}

export async function createCheckIn(data: InsertCheckIn): Promise<CheckIn> {
  const [checkIn] = await db.insert(checkIns).values(data).returning();
  return checkIn;
}

export async function updateCheckIn(id: string, userId: string, data: Partial<InsertCheckIn>): Promise<CheckIn | undefined> {
  const [updated] = await db.update(checkIns)
    .set(data)
    .where(and(eq(checkIns.id, id), eq(checkIns.userId, userId)))
    .returning();
  return updated;
}

export async function deleteCheckIn(id: string, userId: string): Promise<boolean> {
  const result = await db.delete(checkIns).where(and(eq(checkIns.id, id), eq(checkIns.userId, userId)));
  return true;
}

// ─── PASSWORD RESET TOKENS ───
export async function createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<PasswordResetToken> {
  await db.update(passwordResetTokens)
    .set({ used: true })
    .where(and(eq(passwordResetTokens.userId, userId), eq(passwordResetTokens.used, false)));

  const [token] = await db.insert(passwordResetTokens).values({
    userId, tokenHash, expiresAt,
  }).returning();
  return token;
}

export async function getPasswordResetToken(tokenHash: string): Promise<PasswordResetToken | undefined> {
  const [token] = await db.select().from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.tokenHash, tokenHash), eq(passwordResetTokens.used, false)));
  return token;
}

export async function invalidateResetToken(id: string): Promise<void> {
  await db.update(passwordResetTokens).set({ used: true }).where(eq(passwordResetTokens.id, id));
}

export async function invalidateAllUserResetTokens(userId: string): Promise<void> {
  await db.update(passwordResetTokens)
    .set({ used: true })
    .where(and(eq(passwordResetTokens.userId, userId), eq(passwordResetTokens.used, false)));
}

// ─── SHOPPING LIST ───
export async function getShoppingListChecked(planId: string, userId: string): Promise<ShoppingListItem[]> {
  return db.select().from(shoppingListItems)
    .where(and(eq(shoppingListItems.planId, planId), eq(shoppingListItems.userId, userId)));
}

export async function toggleShoppingListItem(planId: string, userId: string, itemKey: string, checked: boolean): Promise<ShoppingListItem> {
  const existing = await db.select().from(shoppingListItems)
    .where(and(
      eq(shoppingListItems.planId, planId),
      eq(shoppingListItems.userId, userId),
      eq(shoppingListItems.itemKey, itemKey),
    ));

  if (existing.length > 0) {
    const [updated] = await db.update(shoppingListItems)
      .set({ checked })
      .where(eq(shoppingListItems.id, existing[0].id))
      .returning();
    return updated;
  }

  const [created] = await db.insert(shoppingListItems).values({
    planId, userId, itemKey, checked,
  }).returning();
  return created;
}

export async function clearShoppingList(planId: string, userId: string): Promise<void> {
  await db.delete(shoppingListItems)
    .where(and(eq(shoppingListItems.planId, planId), eq(shoppingListItems.userId, userId)));
}

// ─── USER SETTINGS ───
export async function getUserSettings(userId: string): Promise<UserSettings | undefined> {
  const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return settings;
}

export async function upsertUserSettings(userId: string, data: {
  mealSchedule?: MealScheduleEntry[];
  waterGoalGlasses?: number;
  enableReminders?: boolean;
}): Promise<UserSettings> {
  const existing = await getUserSettings(userId);
  if (existing) {
    const updates: any = {};
    if (data.mealSchedule !== undefined) updates.mealSchedule = data.mealSchedule;
    if (data.waterGoalGlasses !== undefined) updates.waterGoalGlasses = data.waterGoalGlasses;
    if (data.enableReminders !== undefined) updates.enableReminders = data.enableReminders;
    const [updated] = await db.update(userSettings).set(updates).where(eq(userSettings.userId, userId)).returning();
    return updated;
  }
  const [created] = await db.insert(userSettings).values({
    userId,
    mealSchedule: data.mealSchedule || [],
    waterGoalGlasses: data.waterGoalGlasses ?? 8,
    enableReminders: data.enableReminders ?? true,
  }).returning();
  return created;
}

// ─── WATER TRACKING ───
export async function getWaterTracking(userId: string, date: string): Promise<WaterTracking | undefined> {
  const [entry] = await db.select().from(waterTracking)
    .where(and(eq(waterTracking.userId, userId), eq(waterTracking.date, date)));
  return entry;
}

export async function upsertWaterTracking(userId: string, date: string, glasses: number): Promise<WaterTracking> {
  const existing = await getWaterTracking(userId, date);
  if (existing) {
    const [updated] = await db.update(waterTracking).set({ glasses })
      .where(eq(waterTracking.id, existing.id)).returning();
    return updated;
  }
  const [created] = await db.insert(waterTracking).values({ userId, date, glasses }).returning();
  return created;
}

// ─── AWAY EVENTS ───
export async function createAwayEvent(data: {
  userId: string; planId?: string; date: string; day?: number;
  mealType?: string; context: string; chosenOption?: string; notes?: string;
}): Promise<AwayEvent> {
  const [event] = await db.insert(awayEvents).values({
    userId: data.userId,
    planId: data.planId || null,
    date: data.date,
    day: data.day || null,
    mealType: data.mealType || null,
    context: data.context,
    chosenOption: data.chosenOption || null,
    notes: data.notes || null,
  }).returning();
  return event;
}

export async function getAwayEventsByUser(userId: string, date?: string): Promise<AwayEvent[]> {
  if (date) {
    return db.select().from(awayEvents)
      .where(and(eq(awayEvents.userId, userId), eq(awayEvents.date, date)));
  }
  return db.select().from(awayEvents).where(eq(awayEvents.userId, userId));
}

// ─── COMPLIANCE / SCORING HELPERS ───
export async function getActivePlanForUser(userId: string) {
  const userPlans = await db.select().from(plans)
    .where(eq(plans.userId, userId));
  if (userPlans.length === 0) return null;
  const validStatuses = ["APPROVED", "DRAFT", "PUBLISHED"];
  const validPlans = userPlans.filter(p => validStatuses.includes(p.status || "DRAFT"));
  const pool = validPlans.length > 0 ? validPlans : userPlans;
  const sorted = pool.sort((a, b) =>
    new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  return sorted[0];
}

export async function getActivePlanForShoppingList(userId: string) {
  const userPlans = await db.select().from(plans)
    .where(eq(plans.userId, userId));
  if (userPlans.length === 0) return null;
  const approvedPlans = userPlans
    .filter(p => p.status === "APPROVED" || p.status === "PUBLISHED")
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  const selected = approvedPlans.length > 0
    ? approvedPlans[0]
    : userPlans
        .filter(p => p.status === "DRAFT")
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())[0] || null;
  if (!selected) return null;
  const versions = await db.select().from(planVersions).where(eq(planVersions.planId, selected.id));
  return { ...selected, versions };
}

export async function getAllMealTrackingForUser(userId: string): Promise<MealTracking[]> {
  return db.select().from(mealTracking).where(eq(mealTracking.userId, userId));
}

// ─── PLAN TEMPLATES ───
export async function getTemplatesByCoach(coachId: string): Promise<PlanTemplate[]> {
  return db.select().from(planTemplates)
    .where(and(
      eq(planTemplates.coachId, coachId),
      eq(planTemplates.archived, false),
    ))
    .orderBy(desc(planTemplates.updatedAt));
}

export async function getAllTemplatesForAdmin(): Promise<PlanTemplate[]> {
  return db.select().from(planTemplates)
    .where(eq(planTemplates.archived, false))
    .orderBy(desc(planTemplates.updatedAt));
}

export async function getAssignedTemplatesForNutritionist(nutritionistId: string): Promise<(PlanTemplate & { assignmentId: string })[]> {
  const result = await db.execute(sql`
    SELECT pt.*, ta.id AS assignment_id
    FROM plan_templates pt
    JOIN template_assignments ta ON ta.template_id = pt.id
    WHERE ta.nutritionist_id = ${nutritionistId}
      AND pt.archived = false
    ORDER BY pt.updated_at DESC
  `);
  return (result.rows as any[]).map(r => ({
    id: r.id, coachId: r.coach_id, name: r.name, description: r.description,
    macroType: r.macro_type, mealsPerDay: r.meals_per_day, meals: r.meals,
    tags: r.tags, isGlobal: r.is_global, archived: r.archived,
    sourceTemplateId: r.source_template_id, ownerNutritionistId: r.owner_nutritionist_id,
    createdAt: r.created_at, updatedAt: r.updated_at, assignmentId: r.assignment_id,
  }));
}

export async function getTemplateById(id: string): Promise<PlanTemplate | undefined> {
  const [t] = await db.select().from(planTemplates).where(eq(planTemplates.id, id));
  return t;
}

export async function createTemplate(data: {
  coachId: string; name: string; description?: string; macroType?: string;
  mealsPerDay?: number; meals: PlanMealData[]; tags?: string[];
  isGlobal?: boolean; sourceTemplateId?: string; ownerNutritionistId?: string;
}): Promise<PlanTemplate> {
  const [t] = await db.insert(planTemplates).values({
    coachId: data.coachId,
    name: data.name,
    description: data.description || "",
    macroType: data.macroType || "BALANCED",
    mealsPerDay: data.mealsPerDay || 3,
    meals: data.meals,
    tags: data.tags || [],
    isGlobal: data.isGlobal ?? false,
    sourceTemplateId: data.sourceTemplateId || null,
    ownerNutritionistId: data.ownerNutritionistId || null,
  }).returning();
  return t;
}

export async function forkTemplate(templateId: string, nutritionistId: string): Promise<PlanTemplate | undefined> {
  const original = await getTemplateById(templateId);
  if (!original) return undefined;
  return createTemplate({
    coachId: nutritionistId,
    name: `${original.name} (personalizada)`,
    description: original.description || "",
    macroType: original.macroType || "BALANCED",
    mealsPerDay: original.mealsPerDay || 3,
    meals: original.meals as PlanMealData[],
    tags: (original.tags as string[]) || [],
    isGlobal: false,
    sourceTemplateId: original.id,
    ownerNutritionistId: nutritionistId,
  });
}

export async function duplicateTemplate(id: string, coachId: string, newName?: string): Promise<PlanTemplate | undefined> {
  const original = await getTemplateById(id);
  if (!original) return undefined;
  return createTemplate({
    coachId,
    name: newName || `${original.name} (copia)`,
    description: original.description || "",
    macroType: original.macroType || "BALANCED",
    mealsPerDay: original.mealsPerDay || 3,
    meals: original.meals as PlanMealData[],
    tags: (original.tags as string[]) || [],
    isGlobal: false,
  });
}

export async function updateTemplate(id: string, coachId: string, data: {
  name?: string; description?: string; macroType?: string;
  mealsPerDay?: number; meals?: PlanMealData[]; tags?: string[];
}): Promise<PlanTemplate | undefined> {
  const updates: any = { updatedAt: new Date() };
  if (data.name !== undefined) updates.name = data.name;
  if (data.description !== undefined) updates.description = data.description;
  if (data.macroType !== undefined) updates.macroType = data.macroType;
  if (data.mealsPerDay !== undefined) updates.mealsPerDay = data.mealsPerDay;
  if (data.meals !== undefined) updates.meals = data.meals;
  if (data.tags !== undefined) updates.tags = data.tags;
  const [t] = await db.update(planTemplates).set(updates)
    .where(and(eq(planTemplates.id, id), eq(planTemplates.coachId, coachId)))
    .returning();
  return t;
}

export async function archiveTemplate(id: string, coachId: string): Promise<boolean> {
  const [t] = await db.update(planTemplates).set({ archived: true, updatedAt: new Date() })
    .where(and(eq(planTemplates.id, id), eq(planTemplates.coachId, coachId)))
    .returning();
  return !!t;
}

export async function deleteTemplate(id: string, coachId: string): Promise<boolean> {
  await db.delete(planTemplates)
    .where(and(eq(planTemplates.id, id), eq(planTemplates.coachId, coachId)));
  return true;
}

export async function getTemplateAssignments(templateId: string): Promise<TemplateAssignment[]> {
  return db.select().from(templateAssignments)
    .where(eq(templateAssignments.templateId, templateId));
}

export async function assignTemplateToNutritionist(templateId: string, nutritionistId: string, adminId: string): Promise<TemplateAssignment> {
  const [existing] = await db.select().from(templateAssignments)
    .where(and(
      eq(templateAssignments.templateId, templateId),
      eq(templateAssignments.nutritionistId, nutritionistId),
    ));
  if (existing) return existing;
  const [a] = await db.insert(templateAssignments).values({
    templateId, nutritionistId, assignedByAdminId: adminId,
  }).returning();
  return a;
}

export async function unassignTemplateFromNutritionist(templateId: string, nutritionistId: string): Promise<boolean> {
  await db.delete(templateAssignments)
    .where(and(
      eq(templateAssignments.templateId, templateId),
      eq(templateAssignments.nutritionistId, nutritionistId),
    ));
  return true;
}

// ─── COACH NOTES ───
export async function getNotesByClient(coachId: string, clientId: string): Promise<CoachNote[]> {
  return db.select().from(coachNotes)
    .where(and(eq(coachNotes.coachId, coachId), eq(coachNotes.clientId, clientId)));
}

export async function createNote(data: { coachId: string; clientId: string; type: string; content: string }): Promise<CoachNote> {
  const [n] = await db.insert(coachNotes).values(data).returning();
  return n;
}

export async function deleteNote(id: string, coachId: string): Promise<boolean> {
  await db.delete(coachNotes)
    .where(and(eq(coachNotes.id, id), eq(coachNotes.coachId, coachId)));
  return true;
}

// ─── ALERTS ───
export async function getAlertsByCoach(coachId: string, includeResolved = false): Promise<Alert[]> {
  if (includeResolved) {
    return db.select().from(alerts).where(eq(alerts.coachId, coachId));
  }
  return db.select().from(alerts)
    .where(and(eq(alerts.coachId, coachId), eq(alerts.resolved, false)));
}

export async function getAlertsByClient(coachId: string, clientId: string): Promise<Alert[]> {
  return db.select().from(alerts)
    .where(and(eq(alerts.coachId, coachId), eq(alerts.clientId, clientId)));
}

export async function createAlert(data: {
  coachId: string; clientId: string; type: string;
  severity: string; title: string; message: string;
}): Promise<Alert> {
  const [a] = await db.insert(alerts).values({
    coachId: data.coachId,
    clientId: data.clientId,
    type: data.type,
    severity: data.severity,
    title: data.title,
    message: data.message,
  }).returning();
  return a;
}

export async function resolveAlert(id: string, coachId: string): Promise<Alert | undefined> {
  const [a] = await db.update(alerts)
    .set({ resolved: true, resolvedAt: new Date() })
    .where(and(eq(alerts.id, id), eq(alerts.coachId, coachId)))
    .returning();
  return a;
}

export async function deleteAlert(id: string, coachId: string): Promise<boolean> {
  await db.delete(alerts)
    .where(and(eq(alerts.id, id), eq(alerts.coachId, coachId)));
  return true;
}

// ─── ACHIEVEMENTS ───
export async function getAllAchievements(): Promise<Achievement[]> {
  return db.select().from(achievements);
}

export async function getAchievementByKey(key: string): Promise<Achievement | undefined> {
  const [a] = await db.select().from(achievements).where(eq(achievements.key, key));
  return a;
}

export async function upsertAchievement(data: InsertAchievement): Promise<Achievement> {
  const existing = await getAchievementByKey(data.key);
  if (existing) return existing;
  const [a] = await db.insert(achievements).values(data).returning();
  return a;
}

export async function getUserAchievementsList(userId: string): Promise<(UserAchievement & { achievement?: Achievement })[]> {
  const ua = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
  const allAch = await getAllAchievements();
  const achMap = new Map(allAch.map(a => [a.id, a]));
  return ua.map(u => ({ ...u, achievement: achMap.get(u.achievementId) }));
}

export async function hasUserAchievement(userId: string, achievementId: string): Promise<boolean> {
  const [found] = await db.select().from(userAchievements)
    .where(and(eq(userAchievements.userId, userId), eq(userAchievements.achievementId, achievementId)));
  return !!found;
}

export async function grantAchievement(userId: string, achievementId: string): Promise<UserAchievement> {
  const [ua] = await db.insert(userAchievements).values({ userId, achievementId }).returning();
  return ua;
}

// ─── XP ───
export async function addXp(userId: string, amount: number): Promise<UserSettings> {
  let settings = await getUserSettings(userId);
  if (!settings) {
    settings = await upsertUserSettings(userId, {});
  }
  const newXp = (settings.totalXp || 0) + amount;
  const { getLevelForXp } = await import("@shared/schema");
  const { level } = getLevelForXp(newXp);
  const [updated] = await db.update(userSettings)
    .set({ totalXp: newXp, level })
    .where(eq(userSettings.userId, userId))
    .returning();
  return updated;
}

export async function updateStreak(userId: string, streak: number): Promise<void> {
  let settings = await getUserSettings(userId);
  if (!settings) {
    settings = await upsertUserSettings(userId, {});
  }
  const best = Math.max(settings.bestStreak || 0, streak);
  const today = new Date().toISOString().split('T')[0];
  await db.update(userSettings)
    .set({ currentStreak: streak, bestStreak: best, lastStreakDate: today })
    .where(eq(userSettings.userId, userId));
}

// ─── CHALLENGES ───
export async function getChallengesByCoach(coachId: string): Promise<Challenge[]> {
  return db.select().from(challenges).where(eq(challenges.createdBy, coachId)).orderBy(desc(challenges.createdAt));
}

export async function getChallengeById(id: string): Promise<Challenge | undefined> {
  const [c] = await db.select().from(challenges).where(eq(challenges.id, id));
  return c;
}

export async function createChallenge(data: InsertChallenge): Promise<Challenge> {
  const [c] = await db.insert(challenges).values(data).returning();
  return c;
}

export async function updateChallenge(id: string, data: Partial<InsertChallenge>): Promise<Challenge | undefined> {
  const [c] = await db.update(challenges).set(data).where(eq(challenges.id, id)).returning();
  return c;
}

export async function deleteChallenge(id: string): Promise<boolean> {
  await db.delete(challengeRules).where(eq(challengeRules.challengeId, id));
  await db.delete(challengeAssignments).where(eq(challengeAssignments.challengeId, id));
  await db.delete(challenges).where(eq(challenges.id, id));
  return true;
}

// ─── CHALLENGE RULES ───
export async function getRulesForChallenge(challengeId: string): Promise<ChallengeRule[]> {
  return db.select().from(challengeRules).where(eq(challengeRules.challengeId, challengeId));
}

export async function setRulesForChallenge(challengeId: string, rules: InsertChallengeRule[]): Promise<ChallengeRule[]> {
  await db.delete(challengeRules).where(eq(challengeRules.challengeId, challengeId));
  if (rules.length === 0) return [];
  const inserted = await db.insert(challengeRules).values(rules.map(r => ({ ...r, challengeId }))).returning();
  return inserted;
}

// ─── CHALLENGE ASSIGNMENTS ───
export async function getAssignmentsForUser(userId: string): Promise<(ChallengeAssignment & { challenge?: Challenge; rules?: ChallengeRule[] })[]> {
  const assigns = await db.select().from(challengeAssignments).where(eq(challengeAssignments.userId, userId));
  const challengeIds = Array.from(new Set(assigns.map(a => a.challengeId)));
  if (challengeIds.length === 0) return [];
  const chs = await db.select().from(challenges).where(inArray(challenges.id, challengeIds));
  const chMap = new Map(chs.map(c => [c.id, c]));
  const allRules = await db.select().from(challengeRules).where(inArray(challengeRules.challengeId, challengeIds));
  const rulesMap = new Map<string, ChallengeRule[]>();
  allRules.forEach(r => {
    const arr = rulesMap.get(r.challengeId) || [];
    arr.push(r);
    rulesMap.set(r.challengeId, arr);
  });
  return assigns.map(a => ({ ...a, challenge: chMap.get(a.challengeId), rules: rulesMap.get(a.challengeId) || [] }));
}

export async function getAssignmentsForChallenge(challengeId: string): Promise<ChallengeAssignment[]> {
  return db.select().from(challengeAssignments).where(eq(challengeAssignments.challengeId, challengeId));
}

export async function getAssignmentsByClient(userId: string, coachId: string): Promise<(ChallengeAssignment & { challenge?: Challenge })[]> {
  const assigns = await db.select().from(challengeAssignments).where(eq(challengeAssignments.userId, userId));
  const challengeIds = Array.from(new Set(assigns.map(a => a.challengeId)));
  if (challengeIds.length === 0) return [];
  const chs = await db.select().from(challenges).where(and(inArray(challenges.id, challengeIds), eq(challenges.createdBy, coachId)));
  const chMap = new Map(chs.map(c => [c.id, c]));
  return assigns.filter(a => chMap.has(a.challengeId)).map(a => ({ ...a, challenge: chMap.get(a.challengeId) }));
}

export async function createAssignment(data: InsertChallengeAssignment): Promise<ChallengeAssignment> {
  const [a] = await db.insert(challengeAssignments).values(data).returning();
  return a;
}

export async function updateAssignment(id: string, data: Partial<{ status: string; progressJson: Record<string, any>; completedAt: Date }>): Promise<ChallengeAssignment | undefined> {
  const [a] = await db.update(challengeAssignments).set(data).where(eq(challengeAssignments.id, id)).returning();
  return a;
}

export async function deleteAssignment(id: string): Promise<boolean> {
  await db.delete(challengeAssignments).where(eq(challengeAssignments.id, id));
  return true;
}

export async function getActiveAssignmentsForEvaluation(): Promise<ChallengeAssignment[]> {
  return db.select().from(challengeAssignments).where(eq(challengeAssignments.status, "active"));
}

// ─── REVIEW TASKS ───
export async function createReviewTask(data: InsertReviewTask): Promise<ReviewTask> {
  const [task] = await db.insert(reviewTasks).values(data).returning();
  return task;
}

export async function getReviewTasksByNutritionist(nutritionistId: string, status?: string): Promise<ReviewTask[]> {
  if (status) {
    return db.select().from(reviewTasks).where(and(eq(reviewTasks.nutritionistId, nutritionistId), eq(reviewTasks.status, status))).orderBy(desc(reviewTasks.createdAt));
  }
  return db.select().from(reviewTasks).where(eq(reviewTasks.nutritionistId, nutritionistId)).orderBy(desc(reviewTasks.createdAt));
}

export async function getUnreadReviewCount(nutritionistId: string): Promise<number> {
  const rows = await db.select().from(reviewTasks).where(and(eq(reviewTasks.nutritionistId, nutritionistId), eq(reviewTasks.status, "UNREAD")));
  return rows.length;
}

export async function updateReviewTaskStatus(id: string, status: string): Promise<ReviewTask | undefined> {
  const [task] = await db.update(reviewTasks).set({ status }).where(eq(reviewTasks.id, id)).returning();
  return task;
}

export async function getReviewTaskByPlanId(planId: string): Promise<ReviewTask | undefined> {
  const [task] = await db.select().from(reviewTasks).where(eq(reviewTasks.planId, planId));
  return task;
}

export async function deactivateOtherPlans(userId: string, excludePlanId: string): Promise<number> {
  const activePlans = await db.select().from(plans).where(
    and(
      eq(plans.userId, userId),
      not(eq(plans.id, excludePlanId)),
      inArray(plans.status, ["APPROVED", "PUBLISHED"]),
    )
  );
  if (activePlans.length === 0) return 0;
  const ids = activePlans.map(p => p.id);
  await db.update(plans).set({ status: "DRAFT" }).where(inArray(plans.id, ids));
  return ids.length;
}

export async function repairMultipleActivePlans(): Promise<{ usersFixed: number; plansDeactivated: number }> {
  const allPlans = await db.select().from(plans).where(
    inArray(plans.status, ["APPROVED", "PUBLISHED"])
  );
  const byUser = new Map<string, typeof allPlans>();
  for (const p of allPlans) {
    const arr = byUser.get(p.userId) || [];
    arr.push(p);
    byUser.set(p.userId, arr);
  }
  let usersFixed = 0;
  let plansDeactivated = 0;
  for (const [userId, userPlans] of byUser) {
    if (userPlans.length <= 1) continue;
    const sorted = userPlans.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    const keep = sorted[0];
    const toDeactivate = sorted.slice(1).map(p => p.id);
    await db.update(plans).set({ status: "DRAFT" }).where(inArray(plans.id, toDeactivate));
    usersFixed++;
    plansDeactivated += toDeactivate.length;
  }
  return { usersFixed, plansDeactivated };
}

export async function updatePlanStatus(planId: string, status: string, reviewerUserId?: string, reviewNotes?: string): Promise<Plan | undefined> {
  const updateData: any = { status };
  if (status === "PENDING_REVIEW") updateData.submittedAt = new Date();
  if (status === "APPROVED" || status === "REJECTED") {
    updateData.reviewedAt = new Date();
    if (reviewerUserId) updateData.reviewerUserId = reviewerUserId;
    if (reviewNotes !== undefined) updateData.reviewNotes = reviewNotes;
  }
  const [plan] = await db.update(plans).set(updateData).where(eq(plans.id, planId)).returning();
  if (plan && (status === "APPROVED" || status === "PUBLISHED")) {
    const deactivated = await deactivateOtherPlans(plan.userId, plan.id);
    if (deactivated > 0) {
      console.log(`[plans] Deactivated ${deactivated} previous plan(s) for user ${plan.userId}`);
    }
  }
  return plan;
}

export async function getPendingReviewPlans(nutritionistId: string): Promise<(Plan & { clientName?: string; clientEmail?: string })[]> {
  const clients = await getUsersByCoach(nutritionistId);
  const clientIds = clients.map(c => c.id);
  if (clientIds.length === 0) return [];
  const pendingPlans = await db.select().from(plans).where(and(inArray(plans.userId, clientIds), eq(plans.status, "PENDING_REVIEW"))).orderBy(desc(plans.createdAt));
  const clientMap = new Map(clients.map(c => [c.id, c]));
  return pendingPlans.map(p => ({
    ...p,
    clientName: clientMap.get(p.userId)?.name,
    clientEmail: clientMap.get(p.userId)?.email,
  }));
}

// ─── STAFF VERIFICATION ───
export async function verifyUser(userId: string, verifiedByUserId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    staffVerified: true,
    staffVerifiedAt: new Date(),
    staffVerifiedByUserId: verifiedByUserId,
  }).where(eq(users.id, userId)).returning();
  return user;
}

// ─── APP CONFIG ───
export async function getConfigValue(key: string): Promise<string | null> {
  const [row] = await db.select().from(appConfig).where(eq(appConfig.key, key));
  return row?.value ?? null;
}

export async function setConfigValue(key: string, value: string): Promise<void> {
  const existing = await db.select().from(appConfig).where(eq(appConfig.key, key));
  if (existing.length > 0) {
    await db.update(appConfig).set({ value, updatedAt: new Date() }).where(eq(appConfig.key, key));
  } else {
    await db.insert(appConfig).values({ key, value });
  }
}

export async function getUnverifiedAccessHours(): Promise<number> {
  const val = await getConfigValue("unverifiedAccessHours");
  return val ? parseInt(val, 10) : DEFAULT_UNVERIFIED_ACCESS_HOURS;
}

// ─── TASK EVENTS ───
export async function createTaskEvent(data: {
  clientId: string;
  nutritionistId: string;
  type: TaskEventType;
  scheduledAt: Date;
  notes?: string | null;
}): Promise<TaskEvent> {
  const [event] = await db.insert(taskEvents).values({
    clientId: data.clientId,
    nutritionistId: data.nutritionistId,
    type: data.type,
    status: "SCHEDULED",
    scheduledAt: data.scheduledAt,
    notes: data.notes ?? null,
  }).returning();
  return event;
}

export async function listTaskEvents(params: {
  nutritionistId: string;
  from: Date;
  to: Date;
  status?: TaskEventStatus;
  type?: TaskEventType;
  clientId?: string;
}): Promise<TaskEvent[]> {
  const conditions: any[] = [
    eq(taskEvents.nutritionistId, params.nutritionistId),
    gte(taskEvents.scheduledAt, params.from),
    lte(taskEvents.scheduledAt, params.to),
  ];
  if (params.status) conditions.push(eq(taskEvents.status, params.status));
  if (params.type) conditions.push(eq(taskEvents.type, params.type));
  if (params.clientId) conditions.push(eq(taskEvents.clientId, params.clientId));

  return db.select().from(taskEvents)
    .where(and(...conditions))
    .orderBy(taskEvents.scheduledAt);
}

export async function updateTaskEvent(
  id: string,
  data: { scheduledAt?: Date; status?: TaskEventStatus; notes?: string | null },
): Promise<TaskEvent | undefined> {
  const [event] = await db.update(taskEvents).set({
    ...data,
    updatedAt: new Date(),
  }).where(eq(taskEvents.id, id)).returning();
  return event;
}

// ─── ADMIN ───
export async function listNutritionists(status?: "pending" | "approved") {
  let rows = await db.select().from(users).where(eq(users.role, "B2B"));
  if (status === "pending") rows = rows.filter(u => !u.adminVerified);
  else if (status === "approved") rows = rows.filter(u => !!u.adminVerified);
  return rows.map(u => ({
    id: u.id, email: u.email, name: u.name,
    adminVerified: u.adminVerified ?? false,
    adminVerifiedAt: u.adminVerifiedAt,
    createdAt: u.createdAt,
  }));
}

export async function adminVerifyNutritionist(nutritionistId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    adminVerified: true,
    adminVerifiedAt: new Date(),
  }).where(eq(users.id, nutritionistId)).returning();
  return user;
}

export async function adminRejectNutritionist(nutritionistId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    adminVerified: false,
    adminVerifiedAt: null,
  }).where(eq(users.id, nutritionistId)).returning();
  return user;
}

export async function listPendingReviewPlans() {
  const pending = await db.select().from(plans).where(eq(plans.status, "PENDING_REVIEW"));
  const userIds = [...new Set(pending.map(p => p.userId))];
  const allUsers = userIds.length > 0 ? await db.select().from(users).where(inArray(users.id, userIds)) : [];
  const userMap = new Map(allUsers.map(u => [u.id, u]));
  return pending.map(p => ({
    ...p,
    clientName: userMap.get(p.userId)?.name ?? "",
    clientEmail: userMap.get(p.userId)?.email ?? "",
  }));
}

// ─── WEEKLY CHECK-INS ───
export async function getWeeklyCheckinsByUser(userId: string): Promise<WeeklyCheckin[]> {
  return db.select().from(weeklyCheckins).where(eq(weeklyCheckins.userId, userId));
}

export async function getWeeklyCheckinByWeek(userId: string, weekStart: string): Promise<WeeklyCheckin | undefined> {
  const [row] = await db.select().from(weeklyCheckins)
    .where(and(eq(weeklyCheckins.userId, userId), eq(weeklyCheckins.weekStart, weekStart)));
  return row;
}

export async function getRecentWeeklyCheckins(userId: string, limit: number = 4): Promise<WeeklyCheckin[]> {
  return db.select().from(weeklyCheckins)
    .where(eq(weeklyCheckins.userId, userId))
    .orderBy(desc(weeklyCheckins.weekStart))
    .limit(limit);
}

export async function createWeeklyCheckin(data: InsertWeeklyCheckin): Promise<WeeklyCheckin> {
  const [row] = await db.insert(weeklyCheckins).values(data).returning();
  return row;
}

export async function updateWeeklyCheckin(id: string, userId: string, data: Partial<InsertWeeklyCheckin>): Promise<WeeklyCheckin | undefined> {
  const [row] = await db.update(weeklyCheckins)
    .set(data)
    .where(and(eq(weeklyCheckins.id, id), eq(weeklyCheckins.userId, userId)))
    .returning();
  return row;
}

// ─── PLAN ADJUSTMENTS ───
export async function createPlanAdjustment(data: {
  planId: string; userId: string; deltaKcal: number; newTargetKcal?: number;
  reason: string; appliedBy: string; weeklyCheckinId?: string;
}): Promise<PlanAdjustment> {
  const [row] = await db.insert(planAdjustments).values(data).returning();
  return row;
}

export async function getPlanAdjustments(planId: string): Promise<PlanAdjustment[]> {
  return db.select().from(planAdjustments).where(eq(planAdjustments.planId, planId));
}

// ─── INVITATIONS ───
export async function createInvitation(data: {
  token: string; nutritionistId: string; country?: string;
  clientEmail?: string; clientName?: string; expiresAt?: Date;
}): Promise<Invitation> {
  const [row] = await db.insert(invitations).values(data).returning();
  return row;
}

export async function getInvitationByToken(token: string): Promise<Invitation | undefined> {
  const [row] = await db.select().from(invitations).where(eq(invitations.token, token));
  return row;
}

export async function getInvitationsByNutritionist(nutritionistId: string): Promise<Invitation[]> {
  return db.select().from(invitations)
    .where(eq(invitations.nutritionistId, nutritionistId))
    .orderBy(desc(invitations.createdAt));
}

export async function markInvitationUsed(token: string, userId: string): Promise<void> {
  await db.update(invitations).set({
    usedAt: new Date(),
    usedByUserId: userId,
  }).where(eq(invitations.token, token));
}

export async function updateInvitationSent(id: string): Promise<Invitation | undefined> {
  const [row] = await db.update(invitations).set({
    lastSentAt: new Date(),
    sentCount: sql`COALESCE(sent_count, 0) + 1`,
  }).where(eq(invitations.id, id)).returning();
  return row;
}

export async function getPendingAdminAcceptanceUsers(): Promise<User[]> {
  return db.select().from(users).where(
    and(eq(users.role, "B2C"), eq(users.pendingAdminAcceptance, true))
  ).orderBy(desc(users.createdAt));
}

export async function approveAdminAcceptance(userId: string, nutritionistId?: string): Promise<User | undefined> {
  const updateData: any = { pendingAdminAcceptance: false };
  if (nutritionistId) updateData.coachId = nutritionistId;
  const [row] = await db.update(users).set(updateData).where(eq(users.id, userId)).returning();
  return row;
}

// ─── INGREDIENT CATALOG ───
export async function getAllIngredientCatalog(): Promise<IngredientCatalogEntry[]> {
  return db.select().from(ingredientCatalog).orderBy(ingredientCatalog.canonicalName);
}

export async function getIngredientCatalogByScope(scope: { isGlobal?: boolean; ownerId?: string }): Promise<IngredientCatalogEntry[]> {
  if (scope.ownerId) {
    return db.select().from(ingredientCatalog).where(
      or(eq(ingredientCatalog.isGlobal, true), eq(ingredientCatalog.ownerNutritionistId, scope.ownerId))
    ).orderBy(ingredientCatalog.canonicalName);
  }
  return db.select().from(ingredientCatalog).where(eq(ingredientCatalog.isGlobal, true)).orderBy(ingredientCatalog.canonicalName);
}

export async function findIngredientByCanonical(canonicalName: string): Promise<IngredientCatalogEntry | undefined> {
  const [entry] = await db.select().from(ingredientCatalog).where(
    sql`lower(${ingredientCatalog.canonicalName}) = lower(${canonicalName})`
  );
  return entry;
}

export async function upsertIngredientCatalog(data: {
  canonicalName: string;
  aliases?: string[];
  country?: string;
  foodGroup?: string;
  ownerNutritionistId?: string | null;
  isGlobal?: boolean;
}): Promise<IngredientCatalogEntry> {
  const existing = await findIngredientByCanonical(data.canonicalName);
  if (existing) {
    if (data.aliases && data.aliases.length > 0) {
      const currentAliases = (existing.aliases || []) as string[];
      const merged = [...new Set([...currentAliases, ...data.aliases])];
      await db.update(ingredientCatalog).set({ aliases: merged }).where(eq(ingredientCatalog.id, existing.id));
    }
    return existing;
  }
  const [entry] = await db.insert(ingredientCatalog).values({
    canonicalName: data.canonicalName,
    aliases: data.aliases || [],
    country: data.country || null,
    foodGroup: data.foodGroup || null,
    ownerNutritionistId: data.ownerNutritionistId || null,
    isGlobal: data.isGlobal !== false,
  }).returning();
  return entry;
}

export async function searchIngredientCatalog(query: string, opts?: { ownerId?: string }): Promise<IngredientCatalogEntry[]> {
  const q = `%${query.toLowerCase()}%`;
  const conditions: any[] = [
    or(
      sql`lower(${ingredientCatalog.canonicalName}) LIKE ${q}`,
      sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(${ingredientCatalog.aliases}) AS alias WHERE lower(alias) LIKE ${q})`
    )
  ];
  if (opts?.ownerId) {
    conditions.push(or(eq(ingredientCatalog.isGlobal, true), eq(ingredientCatalog.ownerNutritionistId, opts.ownerId)));
  }
  return db.select().from(ingredientCatalog)
    .where(and(...conditions))
    .orderBy(ingredientCatalog.canonicalName)
    .limit(30);
}

export async function findIngredientByAlias(name: string): Promise<IngredientCatalogEntry | undefined> {
  const normalized = name.toLowerCase().trim();
  const direct = await findIngredientByCanonical(normalized);
  if (direct) return direct;
  const [byAlias] = await db.select().from(ingredientCatalog).where(
    sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(${ingredientCatalog.aliases}) AS alias WHERE lower(alias) = lower(${normalized}))`
  ).limit(1);
  return byAlias;
}

export async function getIngredientCatalogWithRecipeCount(): Promise<Array<IngredientCatalogEntry & { recipeCount: number }>> {
  const allIngredients = await db.select().from(ingredientCatalog).orderBy(ingredientCatalog.canonicalName);
  const allRecipes = await db.select({ id: recipes.id, ingredients: recipes.ingredients }).from(recipes);
  
  return allIngredients.map(ing => {
    const canonical = ing.canonicalName.toLowerCase();
    const aliases = ((ing.aliases || []) as string[]).map(a => a.toLowerCase());
    const allNames = [canonical, ...aliases];
    
    let recipeCount = 0;
    for (const r of allRecipes) {
      const ings = (r.ingredients || []) as Array<{ name: string; canonicalId?: string }>;
      const found = ings.some(i => {
        if (i.canonicalId === ing.id) return true;
        const n = i.name.toLowerCase();
        return allNames.some(a => n.includes(a) || a.includes(n));
      });
      if (found) recipeCount++;
    }
    return { ...ing, recipeCount };
  });
}

// ─── ALL USERS (admin) ───
export async function getAllUsers(): Promise<User[]> {
  return db.select().from(users);
}

// ─── PHOTO MEAL LOGS ───
export async function createPhotoMealLog(data: InsertPhotoMealLog): Promise<PhotoMealLog> {
  const [log] = await db.insert(photoMealLogs).values(data).returning();
  return log;
}

export async function getPhotoMealLogsByUser(userId: string, limit = 50): Promise<PhotoMealLog[]> {
  return db.select().from(photoMealLogs)
    .where(eq(photoMealLogs.userId, userId))
    .orderBy(desc(photoMealLogs.createdAt))
    .limit(limit);
}

export async function getPhotoMealLogById(id: string): Promise<PhotoMealLog | undefined> {
  const [log] = await db.select().from(photoMealLogs).where(eq(photoMealLogs.id, id));
  return log;
}

export async function deletePhotoMealLog(id: string, userId: string): Promise<boolean> {
  const result = await db.delete(photoMealLogs)
    .where(and(eq(photoMealLogs.id, id), eq(photoMealLogs.userId, userId)));
  return (result.rowCount ?? 0) > 0;
}

export async function countPhotoMealLogsToday(userId: string): Promise<number> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const rows = await db.select({ id: photoMealLogs.id }).from(photoMealLogs)
    .where(and(eq(photoMealLogs.userId, userId), gte(photoMealLogs.createdAt, todayStart)));
  return rows.length;
}

// ─── DISABLE / ENABLE USERS ───
export async function disableUser(userId: string, reason?: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    disabled: true,
    disabledAt: new Date(),
    disabledReason: reason || null,
  }).where(eq(users.id, userId)).returning();
  return user;
}

export async function enableUser(userId: string): Promise<User | undefined> {
  const [user] = await db.update(users).set({
    disabled: false,
    disabledAt: null,
    disabledReason: null,
  }).where(eq(users.id, userId)).returning();
  return user;
}

// ─── NUTRITIONIST FEATURE FLAGS ───
export async function getFeatureFlags(nutritionistId: string): Promise<NutritionistFeatureFlags | undefined> {
  const [row] = await db.select().from(nutritionistFeatureFlags)
    .where(eq(nutritionistFeatureFlags.nutritionistId, nutritionistId));
  return row;
}

export async function upsertFeatureFlags(nutritionistId: string, data: Partial<Omit<NutritionistFeatureFlags, 'id' | 'nutritionistId' | 'updatedAt'>>): Promise<NutritionistFeatureFlags> {
  const existing = await getFeatureFlags(nutritionistId);
  if (existing) {
    const [updated] = await db.update(nutritionistFeatureFlags)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(nutritionistFeatureFlags.nutritionistId, nutritionistId))
      .returning();
    return updated;
  }
  const [created] = await db.insert(nutritionistFeatureFlags)
    .values({ nutritionistId, ...data })
    .returning();
  return created;
}

export async function applyFeatureFlagPreset(nutritionistId: string, preset: FeatureFlagPreset): Promise<NutritionistFeatureFlags> {
  const presetData = FEATURE_FLAG_PRESETS[preset];
  return upsertFeatureFlags(nutritionistId, { ...presetData.flags, preset });
}

// ─── RECIPE ACTIVE TOGGLE ───
export async function toggleRecipeActive(recipeId: string, active: boolean): Promise<Recipe | undefined> {
  const [recipe] = await db.update(recipes)
    .set({ active })
    .where(eq(recipes.id, recipeId))
    .returning();
  return recipe;
}

export async function getActiveRecipes() {
  const allRecipes = await db.select().from(recipes).where(eq(recipes.active, true));
  const allRfg = await db.select().from(recipeFoodGroups);
  const allRc = await db.select().from(recipeConditions);
  return allRecipes.map(r => ({
    ...r,
    foodGroupIds: allRfg.filter(fg => fg.recipeId === r.id).map(fg => fg.foodGroupId),
    contraindicatedConditionIds: allRc.filter(rc => rc.recipeId === r.id).map(rc => rc.conditionId),
  }));
}

// ─── PLAN RECOMMENDATIONS ───
export async function updatePlanRecommendations(planId: string, recommendations: string | null): Promise<Plan | undefined> {
  const [plan] = await db.update(plans)
    .set({ recommendations })
    .where(eq(plans.id, planId))
    .returning();
  return plan;
}

// ─── COUNTS FOR LIMIT ENFORCEMENT ───
export async function countActiveClientsByCoach(coachId: string): Promise<number> {
  const rows = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.coachId, coachId), eq(users.role, "B2C"), or(eq(users.disabled, false), sql`${users.disabled} IS NULL`)));
  return rows.length;
}

export async function countRecipesByNutritionist(nutritionistId: string): Promise<number> {
  const rows = await db.select({ id: recipes.id }).from(recipes)
    .where(eq(recipes.ownerNutritionistId, nutritionistId));
  return rows.length;
}

export async function countTemplatesByCoach(coachId: string): Promise<number> {
  const rows = await db.select({ id: planTemplates.id }).from(planTemplates)
    .where(eq(planTemplates.coachId, coachId));
  return rows.length;
}

export async function countPlansThisWeekByCoach(coachId: string): Promise<number> {
  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const clientRows = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.coachId, coachId), eq(users.role, "B2C")));
  const clientIds = clientRows.map(r => r.id);
  if (clientIds.length === 0) return 0;
  const planRows = await db.select({ id: plans.id }).from(plans)
    .where(and(inArray(plans.userId, clientIds), gte(plans.createdAt, weekStart)));
  return planRows.length;
}

// ─── LOGIN LOGS ───
export async function recordLogin(userId: string): Promise<void> {
  await Promise.all([
    db.insert(loginLogs).values({ userId }),
    db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId)),
  ]);
}

export async function getAccessReport(userIds: string[]): Promise<Array<{
  userId: string; name: string; email: string; role: string;
  lastLoginAt: string | null; logins30d: number;
}>> {
  if (userIds.length === 0) return [];
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const userRows = await db.select({
    id: users.id, name: users.name, email: users.email,
    role: users.role, lastLoginAt: users.lastLoginAt,
  }).from(users).where(inArray(users.id, userIds));

  const countRows = await db.select({
    userId: loginLogs.userId,
    cnt: sql<number>`count(*)::int`,
  }).from(loginLogs)
    .where(and(inArray(loginLogs.userId, userIds), gte(loginLogs.loggedAt, thirtyDaysAgo)))
    .groupBy(loginLogs.userId);

  const countMap = new Map(countRows.map(r => [r.userId, r.cnt]));
  return userRows.map(u => ({
    userId: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    logins30d: countMap.get(u.id) ?? 0,
  }));
}

export async function getAccessReportForCoach(coachId: string) {
  const clientRows = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.coachId, coachId), eq(users.role, "B2C")));
  return getAccessReport(clientRows.map(r => r.id));
}

export async function getAccessReportForAdmin() {
  const allRows = await db.select({ id: users.id }).from(users);
  return getAccessReport(allRows.map(r => r.id));
}
