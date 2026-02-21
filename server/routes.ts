import type { Express } from "express";
import { type Server } from "http";
import crypto from "crypto";
import { authMiddleware, requireRole, hashPassword, comparePassword, generateToken, type AuthRequest } from "./auth";
import * as store from "./storage";
import { log } from "./index";

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // ════════════════════════════════════════════
  // AUTH
  // ════════════════════════════════════════════
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { email, name, password, role } = req.body;
      if (!email || !password) return res.status(400).json({ message: "Email y contraseña son requeridos" });
      
      const existing = await store.getUserByEmail(email);
      if (existing) return res.status(409).json({ message: "Email ya registrado" });

      const userRole = role === "B2B" ? "B2B" : "B2C";
      const user = await store.createUser({
        email,
        name: name || email.split("@")[0],
        password: hashPassword(password),
        role: userRole,
      });

      const token = generateToken(user.id, user.role);
      res.status(201).json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (err: any) {
      log(`Register error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al registrar" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) return res.status(400).json({ message: "Email y contraseña son requeridos" });

      const user = await store.getUserByEmail(email);
      if (!user) return res.status(401).json({ message: "No existe una cuenta con ese email. ¿Quieres registrarte?" });
      if (!comparePassword(password, user.password)) return res.status(401).json({ message: "Contraseña incorrecta" });

      const token = generateToken(user.id, user.role);
      res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (err: any) {
      log(`Login error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al iniciar sesión" });
    }
  });

  app.get("/api/me", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      const profile = await store.getProfileByUserId(user.id);
      res.json({
        id: user.id, email: user.email, name: user.name, role: user.role,
        profileComplete: !!profile?.age,
        profile: profile || null,
      });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  // ════════════════════════════════════════════
  // PASSWORD RESET
  // ════════════════════════════════════════════
  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ message: "Email es requerido" });

      const ip = req.ip || req.socket.remoteAddress || "unknown";
      if (!checkRateLimit(`forgot:${ip}`) || !checkRateLimit(`forgot:${email.toLowerCase()}`)) {
        return res.status(429).json({ message: "Demasiados intentos. Intenta de nuevo en 15 minutos." });
      }

      const genericMsg = "Si existe una cuenta con ese email, recibirás un enlace para restablecer tu contraseña.";

      const user = await store.getUserByEmail(email.toLowerCase().trim());
      if (!user) {
        return res.json({ message: genericMsg });
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await store.createPasswordResetToken(user.id, tokenHash, expiresAt);

      const resetUrl = `${req.protocol}://${req.get("host")}/auth/reset?token=${rawToken}`;
      log(`[RESET LINK] ${resetUrl}`, "auth");

      res.json({ message: genericMsg, resetLink: resetUrl });
    } catch (err: any) {
      log(`Forgot password error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al procesar la solicitud" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = req.body;
      if (!token || !password) return res.status(400).json({ message: "Token y nueva contraseña son requeridos" });
      if (password.length < 6) return res.status(400).json({ message: "La contraseña debe tener al menos 6 caracteres" });

      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const resetToken = await store.getPasswordResetToken(tokenHash);

      if (!resetToken) {
        return res.status(400).json({ message: "Enlace inválido o ya utilizado" });
      }

      if (new Date() > resetToken.expiresAt) {
        await store.invalidateResetToken(resetToken.id);
        return res.status(400).json({ message: "El enlace ha expirado. Solicita uno nuevo." });
      }

      await store.updateUser(resetToken.userId, { password: hashPassword(password) });
      await store.invalidateResetToken(resetToken.id);

      log(`Password reset completed for user ${resetToken.userId}`, "auth");
      res.json({ message: "Contraseña actualizada correctamente" });
    } catch (err: any) {
      log(`Reset password error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al restablecer la contraseña" });
    }
  });

  // ════════════════════════════════════════════
  // PROFILE
  // ════════════════════════════════════════════
  app.get("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const profile = await store.getProfileByUserId(req.userId!);
      res.json(profile || null);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  function sanitizeProfileBody(body: any, userId: string) {
    const toNum = (v: any): number | null => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return isNaN(n) ? null : n;
    };
    const toNumOrDefault = (v: any, def: number): number => {
      const n = toNum(v);
      return n != null ? n : def;
    };
    const pPct = toNum(body.proteinPct);
    const cPct = toNum(body.carbsPct);
    const fPct = toNum(body.fatPct);

    if (pPct != null && cPct != null && fPct != null) {
      const sum = pPct + cPct + fPct;
      if (sum !== 100) {
        return { error: `Los porcentajes deben sumar 100 (actual: ${sum}%)` };
      }
    }

    const toReal = (v: any): number | null => {
      if (v === null || v === undefined || v === '') return null;
      const n = parseFloat(v);
      return isNaN(n) ? null : n;
    };

    return {
      data: {
        userId,
        age: toNum(body.age),
        sex: body.sex || null,
        height: toNum(body.height),
        weight: toNum(body.weight),
        activityLevel: body.activityLevel || null,
        goal: body.goal || null,
        dietStyle: body.dietStyle || null,
        macroType: body.macroType || null,
        mealsPerDay: toNumOrDefault(body.mealsPerDay, 3),
        bmrKcal: toNum(body.bmrKcal),
        calorieTargetKcal: toNum(body.calorieTargetKcal),
        proteinPct: pPct,
        carbsPct: cPct,
        fatPct: fPct,
        restrictions: Array.isArray(body.restrictions) ? body.restrictions : [],
        allergies: Array.isArray(body.allergies) ? body.allergies : [],
        conditions: Array.isArray(body.conditions) ? body.conditions : [],
        lastMenstruationDate: body.noMenstruo ? null : (body.lastMenstruationDate || null),
        noMenstruo: !!body.noMenstruo,
        fatMassKg: toReal(body.fatMassKg),
        muscleMassKg: toReal(body.muscleMassKg),
        waistCm: toReal(body.waistCm),
        hipCm: toReal(body.hipCm),
      },
    };
  }

  app.post("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const result = sanitizeProfileBody(req.body, req.userId!);
      if (result.error) return res.status(400).json({ message: result.error });
      const profile = await store.upsertProfile(result.data!);
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: "Error al guardar perfil" });
    }
  });

  app.put("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const result = sanitizeProfileBody(req.body, req.userId!);
      if (result.error) return res.status(400).json({ message: result.error });
      const profile = await store.upsertProfile(result.data!);
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar perfil" });
    }
  });

  // ════════════════════════════════════════════
  // FOOD GROUPS & CONDITIONS (read-only catalogs)
  // ════════════════════════════════════════════
  app.get("/api/food-groups", async (_req, res) => {
    res.json(await store.getAllFoodGroups());
  });

  app.get("/api/conditions", async (_req, res) => {
    res.json(await store.getAllConditions());
  });

  // ════════════════════════════════════════════
  // RECIPES
  // ════════════════════════════════════════════
  app.get("/api/recipes", async (_req, res) => {
    res.json(await store.getAllRecipes());
  });

  app.post("/api/recipes", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { name, description, calories, protein, carbs, fat, macroType, image, foodGroupIds, contraindicatedConditionIds, tags, micronutrients } = req.body;
      if (!name) return res.status(400).json({ message: "Nombre es requerido" });
      const recipe = await store.createRecipe({
        name, description: description || "", calories: calories || 0,
        protein: protein || 0, carbs: carbs || 0, fat: fat || 0,
        macroType: macroType || "BALANCED", image,
        foodGroupIds: foodGroupIds || [], contraindicatedConditionIds: contraindicatedConditionIds || [],
        createdBy: req.userId,
        tags: tags || {},
        micronutrients: micronutrients || {},
      });
      res.status(201).json(recipe);
    } catch (err: any) {
      log(`Create recipe error: ${err.message}`, "recipes");
      res.status(500).json({ message: "Error al crear receta" });
    }
  });

  app.put("/api/recipes/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { name, description, calories, protein, carbs, fat, macroType, image, foodGroupIds, contraindicatedConditionIds, tags, micronutrients } = req.body;
      const recipe = await store.updateRecipe(req.params.id as string, {
        name, description: description || "", calories: calories || 0,
        protein: protein || 0, carbs: carbs || 0, fat: fat || 0,
        macroType: macroType || "BALANCED", image,
        foodGroupIds: foodGroupIds || [], contraindicatedConditionIds: contraindicatedConditionIds || [],
        tags: tags || {},
        micronutrients: micronutrients || {},
      });
      res.json(recipe);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar receta" });
    }
  });

  app.delete("/api/recipes/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      await store.deleteRecipe(req.params.id as string);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar receta" });
    }
  });

  // ════════════════════════════════════════════
  // CHECK-INS (B2C)
  // ════════════════════════════════════════════
  app.get("/api/check-ins", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const checkIns = await store.getCheckInsByUser(req.userId!);
      res.json(checkIns);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins" });
    }
  });

  app.post("/api/check-ins", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { date, weight, fatMassKg, muscleMassKg, waistCm, hipCm, notes } = req.body;
      if (!date) return res.status(400).json({ message: "La fecha es requerida" });
      const toReal = (v: any) => { const n = parseFloat(v); return isNaN(n) ? null : n; };
      const checkIn = await store.createCheckIn({
        userId: req.userId!,
        date,
        weight: toReal(weight),
        fatMassKg: toReal(fatMassKg),
        muscleMassKg: toReal(muscleMassKg),
        waistCm: toReal(waistCm),
        hipCm: toReal(hipCm),
        notes: notes || null,
      });
      res.status(201).json(checkIn);
    } catch (err: any) {
      log(`Create check-in error: ${err.message}`, "check-ins");
      res.status(500).json({ message: "Error al crear check-in" });
    }
  });

  app.put("/api/check-ins/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { date, weight, fatMassKg, muscleMassKg, waistCm, hipCm, notes } = req.body;
      const toReal = (v: any) => { const n = parseFloat(v); return isNaN(n) ? null : n; };
      const updated = await store.updateCheckIn(req.params.id as string, req.userId!, {
        date: date || undefined,
        weight: toReal(weight),
        fatMassKg: toReal(fatMassKg),
        muscleMassKg: toReal(muscleMassKg),
        waistCm: toReal(waistCm),
        hipCm: toReal(hipCm),
        notes: notes || null,
      });
      if (!updated) return res.status(404).json({ message: "Check-in no encontrado" });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar check-in" });
    }
  });

  app.delete("/api/check-ins/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      await store.deleteCheckIn(req.params.id as string, req.userId!);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar check-in" });
    }
  });

  // ════════════════════════════════════════════
  // PLAN GENERATOR HELPERS
  // ════════════════════════════════════════════
  function getMealTypesForCount(count: number): string[] {
    const base = ["Desayuno", "Almuerzo", "Cena"];
    if (count <= 3) return base;
    if (count === 4) return [...base, "Merienda"];
    if (count === 5) return [...base, "Merienda", "Snack"];
    return [...base, "Merienda", "Snack", "Colación"];
  }

  function calculateDailyCalories(profile: any, warnings: string[]): number {
    if (profile.calorieTargetKcal) return profile.calorieTargetKcal;

    let bmr = profile.bmrKcal;
    if (!bmr && profile.weight && profile.height && profile.age && profile.sex) {
      if (profile.sex === "M") {
        bmr = Math.round(10 * profile.weight + 6.25 * profile.height - 5 * profile.age + 5);
      } else {
        bmr = Math.round(10 * profile.weight + 6.25 * profile.height - 5 * profile.age - 161);
      }
      warnings.push(`BMR calculado automáticamente: ${bmr} kcal (Mifflin-St Jeor).`);
    }

    if (!bmr) return 0;

    const activityMultipliers: Record<string, number> = {
      SEDENTARY: 1.2, LIGHT: 1.375, MODERATE: 1.55, ACTIVE: 1.725, VERY_ACTIVE: 1.9,
    };
    const multiplier = activityMultipliers[profile.activityLevel || "MODERATE"] || 1.55;
    let tdee = Math.round(bmr * multiplier);

    const goalAdjustments: Record<string, number> = {
      LOSE_WEIGHT: -500, MAINTAIN: 0, GAIN_MUSCLE: 300,
    };
    tdee += goalAdjustments[profile.goal || "MAINTAIN"] || 0;

    return tdee;
  }

  function calculateMacroGrams(calories: number, profile: any): { proteinG: number; carbsG: number; fatG: number } | null {
    if (profile.proteinPct == null || profile.carbsPct == null || profile.fatPct == null) return null;
    return {
      proteinG: Math.round((calories * profile.proteinPct / 100) / 4),
      carbsG: Math.round((calories * profile.carbsPct / 100) / 4),
      fatG: Math.round((calories * profile.fatPct / 100) / 9),
    };
  }

  async function generatePlanForProfile(profile: any, userId: string, planNameSuffix: string, warnings: string[]) {
    const startTime = Date.now();
    const MAX_TIME_MS = 10000;

    let allRecipes = await store.getAllRecipes();
    if (allRecipes.length === 0) {
      return { error: "No hay recetas en la base de datos", warnings: ["No hay recetas disponibles."] };
    }

    const userConditions = (profile.conditions as string[]) || [];
    if (userConditions.length > 0) {
      const before = allRecipes.length;
      allRecipes = allRecipes.filter(r =>
        !r.contraindicatedConditionIds.some((cId: string) => userConditions.includes(cId))
      );
      if (allRecipes.length < before) {
        warnings.push(`Se excluyeron ${before - allRecipes.length} receta(s) contraindicada(s) por patologías.`);
      }
    }

    if (allRecipes.length === 0) {
      return { error: null, plan: null, warnings: ["Todas las recetas están contraindicadas."] };
    }

    if (allRecipes.length < 3) {
      warnings.push(`Solo hay ${allRecipes.length} receta(s) compatibles. El plan tendrá poca variedad.`);
    }

    const macroType = profile.macroType || "BALANCED";
    const matching = allRecipes.filter(r => r.macroType === macroType);
    const weighted = matching.length > 0
      ? [...allRecipes, ...matching, ...matching]
      : allRecipes;

    if (matching.length === 0) {
      warnings.push(`No hay recetas del tipo ${macroType}. Se usaron recetas mixtas.`);
    }

    const mealsPerDay = Math.min(6, Math.max(3, profile.mealsPerDay || 3));
    const mealTypes = getMealTypesForCount(mealsPerDay);
    const meals: { day: number; type: string; recipeId: string }[] = [];
    const MAX_ATTEMPTS = 5;

    for (let day = 1; day <= 7; day++) {
      if (Date.now() - startTime > MAX_TIME_MS) {
        warnings.push(`Timeout: se generaron solo ${day - 1} días.`);
        break;
      }
      for (const type of mealTypes) {
        let selected: typeof weighted[0] | undefined;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          selected = weighted[Math.floor(Math.random() * weighted.length)];
          if (selected) break;
        }
        if (selected) {
          meals.push({ day, type, recipeId: selected.id });
        }
      }
    }

    const dailyCalories = calculateDailyCalories(profile, warnings);
    const macros = calculateMacroGrams(dailyCalories, profile);

    const macrosApprox = dailyCalories > 0 ? {
      dailyCalories,
      ...(macros || {}),
    } : undefined;

    const planName = `Plan Semanal - ${macroType}${planNameSuffix}`;
    const plan = await store.createPlan({
      userId, name: planName,
      macroType, meals,
    });

    return { error: null, plan, warnings, macrosApprox };
  }

  // ════════════════════════════════════════════
  // PLAN GENERATOR (B2C)
  // ════════════════════════════════════════════
  app.post("/api/plans/generate", authMiddleware, async (req: AuthRequest, res) => {
    const warnings: string[] = [];
    try {
      log(`Plan generation started for user ${req.userId}`, "plans");
      const profile = await store.getProfileByUserId(req.userId!);
      if (!profile) {
        return res.status(400).json({ message: "Debes completar tu perfil antes de generar un plan" });
      }

      const result = await generatePlanForProfile(profile, req.userId!, "", warnings);
      if (result.error) {
        return res.status(400).json({ message: result.error, warnings: result.warnings });
      }
      if (!result.plan) {
        return res.status(200).json({ plan: null, warnings: result.warnings });
      }

      log(`Plan generated with ${warnings.length} warning(s)`, "plans");
      res.status(201).json({ plan: result.plan, warnings: result.warnings, macrosApprox: result.macrosApprox });
    } catch (err: any) {
      log(`Plan generation error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al generar plan", warnings });
    }
  });

  app.get("/api/plans", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const userPlans = await store.getPlansByUser(req.userId!);
      // B2C only sees PUBLISHED plans
      if (req.userRole === "B2C") {
        // Actually B2C can see their own plans in any status
      }
      res.json(userPlans);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.get("/api/plans/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.id as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      // B2C can only see published plans of others, but always their own
      if (req.userRole === "B2C" && plan.userId !== req.userId && plan.status !== "PUBLISHED") {
        return res.status(403).json({ message: "No tienes acceso a este plan" });
      }

      // Enrich meals with recipe names + tracking data
      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      const tracking = await store.getMealTrackingForPlan(plan.id, plan.userId);
      const trackingMap = new Map(tracking.map(t => [`${t.day}-${t.mealType}`, t]));
      const enrichedMeals = latestVersion
        ? (latestVersion.meals as any[]).map(m => ({
            ...m,
            recipe: recipeMap.get(m.recipeId) || null,
            tracking: trackingMap.get(`${m.day}-${m.type}`) || null,
          }))
        : [];

      res.json({ ...plan, enrichedMeals });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  // ════════════════════════════════════════════
  // MEAL TRACKING & SUBSTITUTION (B2C)
  // ════════════════════════════════════════════
  app.put("/api/plans/:planId/meals/track", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { day, mealType, completed, gramsConsumed, feedback } = req.body;
      if (!day || !mealType) return res.status(400).json({ message: "day y mealType son requeridos" });

      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      if (plan.userId !== req.userId) return res.status(403).json({ message: "No tienes acceso" });

      const toReal = (v: any) => { if (v === null || v === undefined || v === '') return null; const n = parseFloat(v); return isNaN(n) ? null : n; };

      const result = await store.upsertMealTracking({
        planId: plan.id,
        userId: req.userId!,
        day: Number(day),
        mealType,
        completed: completed !== undefined ? !!completed : undefined,
        gramsConsumed: gramsConsumed !== undefined ? toReal(gramsConsumed) : undefined,
        feedback: feedback !== undefined ? feedback : undefined,
      });

      res.json(result);
    } catch (err: any) {
      log(`Meal tracking error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al guardar seguimiento" });
    }
  });

  app.get("/api/plans/:planId/alternatives/:recipeId", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      if (plan.userId !== req.userId) return res.status(403).json({ message: "No tienes acceso" });

      const currentRecipe = await store.getRecipeById(req.params.recipeId as string);
      if (!currentRecipe) return res.status(404).json({ message: "Receta no encontrada" });

      const allRecipes = await store.getAllRecipes();

      // Get user profile for condition filtering
      const profile = await store.getProfileByUserId(req.userId!);
      const userConditions = (profile?.conditions as string[]) || [];

      // Filter: same macro type preferred, exclude contraindicated, exclude current
      let candidates = allRecipes.filter(r => r.id !== currentRecipe.id);

      if (userConditions.length > 0) {
        candidates = candidates.filter(r =>
          !r.contraindicatedConditionIds.some((cId: string) => userConditions.includes(cId))
        );
      }

      // Score and sort: same macroType first, then by calorie similarity
      const scored = candidates.map(r => ({
        ...r,
        score: (r.macroType === currentRecipe.macroType ? 100 : 0) -
          Math.abs(r.calories - currentRecipe.calories) * 0.1,
      })).sort((a, b) => b.score - a.score);

      res.json(scored.slice(0, 8));
    } catch (err: any) {
      log(`Alternatives error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al obtener alternativas" });
    }
  });

  app.post("/api/plans/:planId/meals/substitute", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { day, mealType, oldRecipeId, newRecipeId } = req.body;
      if (!day || !mealType || !oldRecipeId || !newRecipeId) {
        return res.status(400).json({ message: "Faltan datos para la sustitución" });
      }

      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      if (plan.userId !== req.userId) return res.status(403).json({ message: "No tienes acceso" });

      const newVersion = await store.substituteMeal(plan.id, Number(day), mealType, newRecipeId, oldRecipeId);
      if (!newVersion) return res.status(400).json({ message: "No se pudo sustituir la comida" });

      // Re-fetch the plan with enriched data
      const updatedPlan = await store.getPlanById(plan.id);
      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = updatedPlan!.versions.sort((a, b) => b.version - a.version)[0];
      const tracking = await store.getMealTrackingForPlan(plan.id, plan.userId);
      const trackingMap = new Map(tracking.map(t => [`${t.day}-${t.mealType}`, t]));
      const enrichedMeals = (latestVersion.meals as any[]).map(m => ({
        ...m,
        recipe: recipeMap.get(m.recipeId) || null,
        tracking: trackingMap.get(`${m.day}-${m.type}`) || null,
      }));

      res.json({ ...updatedPlan, enrichedMeals });
    } catch (err: any) {
      log(`Substitute error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al sustituir comida" });
    }
  });

  // ════════════════════════════════════════════
  // SHOPPING LIST (B2C)
  // ════════════════════════════════════════════
  app.get("/api/plans/:planId/shopping-list", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      if (plan.userId !== req.userId) return res.status(403).json({ message: "No tienes acceso" });

      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      if (!latestVersion) return res.json({ items: [], checkedItems: [] });

      const meals = latestVersion.meals as any[];
      const aggregated = new Map<string, { name: string; quantity: number; unit: string; recipes: string[] }>();

      for (const meal of meals) {
        const recipe = recipeMap.get(meal.recipeId);
        if (!recipe) {
          const key = `generic:${meal.recipeId}`;
          if (!aggregated.has(key)) {
            aggregated.set(key, { name: `Ingredientes de receta desconocida`, quantity: 1, unit: "porción", recipes: [] });
          }
          continue;
        }

        const ingredients = (recipe as any).ingredients as any[] | undefined;
        if (!ingredients || ingredients.length === 0) {
          const key = `generic:${recipe.id}`;
          if (!aggregated.has(key)) {
            aggregated.set(key, { name: `Ingredientes de ${recipe.name}`, quantity: 0, unit: "porción", recipes: [] });
          }
          const entry = aggregated.get(key)!;
          entry.quantity += 1;
          if (!entry.recipes.includes(recipe.name)) entry.recipes.push(recipe.name);
          continue;
        }

        for (const ing of ingredients) {
          const key = `${ing.name.toLowerCase().trim()}:${ing.unit.toLowerCase().trim()}`;
          if (!aggregated.has(key)) {
            aggregated.set(key, { name: ing.name, quantity: 0, unit: ing.unit, recipes: [] });
          }
          const entry = aggregated.get(key)!;
          entry.quantity += ing.quantity;
          if (!entry.recipes.includes(recipe.name)) entry.recipes.push(recipe.name);
        }
      }

      const items = Array.from(aggregated.entries()).map(([key, val]) => ({
        key,
        name: val.name,
        quantity: Math.round(val.quantity * 100) / 100,
        unit: val.unit,
        recipes: val.recipes,
      })).sort((a, b) => a.name.localeCompare(b.name, "es"));

      const checkedItems = await store.getShoppingListChecked(plan.id, req.userId!);
      const checkedKeys = new Set(checkedItems.filter(i => i.checked).map(i => i.itemKey));

      res.json({
        items: items.map(i => ({ ...i, checked: checkedKeys.has(i.key) })),
        planName: plan.name,
      });
    } catch (err: any) {
      log(`Shopping list error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al generar lista de compras" });
    }
  });

  app.put("/api/plans/:planId/shopping-list/toggle", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { itemKey, checked } = req.body;
      if (!itemKey || checked === undefined) return res.status(400).json({ message: "itemKey y checked son requeridos" });

      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      if (plan.userId !== req.userId) return res.status(403).json({ message: "No tienes acceso" });

      const result = await store.toggleShoppingListItem(plan.id, req.userId!, itemKey, !!checked);
      res.json(result);
    } catch (err: any) {
      log(`Shopping list toggle error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al actualizar item" });
    }
  });

  // ════════════════════════════════════════════
  // B2B PANEL
  // ════════════════════════════════════════════
  app.get("/api/b2b/clients", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clients = await store.getUsersByCoach(req.userId!);
      const result = await Promise.all(clients.map(async (c) => {
        const profile = await store.getProfileByUserId(c.id);
        const clientPlans = await store.getPlansByUser(c.id);
        return {
          id: c.id, email: c.email, name: c.name, role: c.role,
          profileComplete: !!profile?.age,
          planCount: clientPlans.length,
          latestPlanStatus: clientPlans.length > 0 ? clientPlans[clientPlans.length - 1].status : null,
        };
      }));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.post("/api/b2b/clients", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { email, name } = req.body;
      if (!email) return res.status(400).json({ message: "Email es requerido" });
      
      const existing = await store.getUserByEmail(email);
      if (existing) return res.status(409).json({ message: "Email ya registrado" });

      const tempPassword = `temp-${Math.random().toString(36).substr(2, 8)}`;
      const user = await store.createUser({
        email,
        name: name || email.split("@")[0],
        password: hashPassword(tempPassword),
        role: "B2C",
        coachId: req.userId!,
      });

      res.status(201).json({
        id: user.id, email: user.email, name: user.name,
        tempPassword,
      });
    } catch (err: any) {
      log(`Create client error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear cliente" });
    }
  });

  app.put("/api/b2b/clients/:clientId", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const client = await store.getUserById(clientId);
      if (!client || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const { name, email } = req.body;
      const updateData: { name?: string; email?: string } = {};
      if (name) updateData.name = name;
      if (email) updateData.email = email;
      const updated = await store.updateUser(clientId, updateData);
      res.json(updated);
    } catch (err: any) {
      log(`Update client error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al actualizar cliente" });
    }
  });

  app.get("/api/b2b/clients/:clientId/profile", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const client = await store.getUserById(clientId);
      if (!client || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const profile = await store.getProfileByUserId(clientId);
      res.json(profile || {});
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.put("/api/b2b/clients/:clientId/profile", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const client = await store.getUserById(clientId);
      if (!client || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const result = sanitizeProfileBody(req.body, clientId);
      if (result.error) return res.status(400).json({ message: result.error });
      const profile = await store.upsertProfile(result.data!);
      res.json(profile);
    } catch (err: any) {
      log(`Update client profile error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al actualizar perfil del cliente" });
    }
  });

  app.get("/api/b2b/clients/:clientId/check-ins", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const client = await store.getUserById(clientId);
      if (!client || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const checkIns = await store.getCheckInsByUser(clientId);
      res.json(checkIns);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins del cliente" });
    }
  });

  app.get("/api/b2b/clients/:clientId/plans", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientPlans = await store.getPlansByUser(req.params.clientId as string);
      res.json(clientPlans);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.post("/api/b2b/clients/:clientId/plans/generate", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    const warnings: string[] = [];
    try {
      const clientId = req.params.clientId as string;
      const client = await store.getUserById(clientId);
      if (!client || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }

      const profile = await store.getProfileByUserId(clientId);
      if (!profile || !profile.age) {
        return res.status(400).json({ message: "El paciente no tiene perfil nutricional completo. Complételo antes de generar un plan." });
      }

      const result = await generatePlanForProfile(profile, clientId, ` (${client.name})`, warnings);
      if (result.error) {
        return res.status(400).json({ message: result.error, warnings: result.warnings });
      }
      if (!result.plan) {
        return res.status(200).json({ plan: null, warnings: result.warnings });
      }

      log(`B2B plan generated for client ${clientId}`, "plans");
      res.status(201).json({ plan: result.plan, warnings: result.warnings, macrosApprox: result.macrosApprox });
    } catch (err: any) {
      log(`B2B plan generation error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al generar plan", warnings });
    }
  });

  app.get("/api/b2b/plans/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.id as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      
      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      const enrichedMeals = latestVersion
        ? (latestVersion.meals as any[]).map(m => ({
            ...m,
            recipe: recipeMap.get(m.recipeId) || null,
          }))
        : [];

      res.json({ ...plan, enrichedMeals, latestVersion });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.get("/api/b2b/plans/:id/versions", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const versions = await store.getPlanVersions(req.params.id as string);
      res.json(versions);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.patch("/api/b2b/plans/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { day, type, newRecipeId } = req.body;
      if (!day || !type || !newRecipeId) {
        return res.status(400).json({ message: "day, type y newRecipeId son requeridos" });
      }

      const latestVersion = await store.getLatestPlanVersion(req.params.id as string);
      if (!latestVersion) return res.status(404).json({ message: "Plan sin versiones" });

      const currentMeals = latestVersion.meals as any[];
      const updatedMeals = currentMeals.map(m => {
        if (m.day === day && m.type === type) {
          return { ...m, recipeId: newRecipeId };
        }
        return m;
      });

      const newVersion = await store.createPlanVersion(req.params.id as string, updatedMeals);
      res.json(newVersion);
    } catch (err: any) {
      res.status(500).json({ message: "Error al editar plan" });
    }
  });

  app.post("/api/b2b/plans/:id/publish", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const plan = await store.publishPlan(req.params.id as string);
      res.json(plan);
    } catch (err: any) {
      res.status(500).json({ message: "Error al publicar plan" });
    }
  });

  return httpServer;
}
