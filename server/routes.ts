import type { Express } from "express";
import { type Server } from "http";
import { authMiddleware, requireRole, hashPassword, comparePassword, generateToken, type AuthRequest } from "./auth";
import * as store from "./storage";
import { log } from "./index";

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

  app.post("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const profile = await store.upsertProfile({ userId: req.userId!, ...req.body });
      res.json(profile);
    } catch (err: any) {
      res.status(500).json({ message: "Error al guardar perfil" });
    }
  });

  app.put("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const profile = await store.upsertProfile({ userId: req.userId!, ...req.body });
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
      const { name, description, calories, protein, carbs, fat, macroType, image, foodGroupIds, contraindicatedConditionIds } = req.body;
      if (!name) return res.status(400).json({ message: "Nombre es requerido" });
      const recipe = await store.createRecipe({
        name, description: description || "", calories: calories || 0,
        protein: protein || 0, carbs: carbs || 0, fat: fat || 0,
        macroType: macroType || "BALANCED", image,
        foodGroupIds: foodGroupIds || [], contraindicatedConditionIds: contraindicatedConditionIds || [],
        createdBy: req.userId,
      });
      res.status(201).json(recipe);
    } catch (err: any) {
      log(`Create recipe error: ${err.message}`, "recipes");
      res.status(500).json({ message: "Error al crear receta" });
    }
  });

  app.put("/api/recipes/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { name, description, calories, protein, carbs, fat, macroType, image, foodGroupIds, contraindicatedConditionIds } = req.body;
      const recipe = await store.updateRecipe(req.params.id as string, {
        name, description: description || "", calories: calories || 0,
        protein: protein || 0, carbs: carbs || 0, fat: fat || 0,
        macroType: macroType || "BALANCED", image,
        foodGroupIds: foodGroupIds || [], contraindicatedConditionIds: contraindicatedConditionIds || [],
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
  // PLAN GENERATOR
  // ════════════════════════════════════════════
  app.post("/api/plans/generate", authMiddleware, async (req: AuthRequest, res) => {
    const startTime = Date.now();
    const MAX_TIME_MS = 10000;
    const warnings: string[] = [];

    try {
      log(`Plan generation started for user ${req.userId}`, "plans");
      
      const profile = await store.getProfileByUserId(req.userId!);
      if (!profile) {
        return res.status(400).json({ message: "Debes completar tu perfil antes de generar un plan" });
      }

      let allRecipes = await store.getAllRecipes();
      if (allRecipes.length === 0) {
        return res.status(400).json({ message: "No hay recetas en la base de datos", warnings: ["La base de datos no tiene recetas. Contacte al nutricionista."] });
      }

      // Filter contraindicated recipes
      const userConditions = (profile.conditions as string[]) || [];
      if (userConditions.length > 0) {
        const before = allRecipes.length;
        allRecipes = allRecipes.filter(r =>
          !r.contraindicatedConditionIds.some((cId: string) => userConditions.includes(cId))
        );
        if (allRecipes.length < before) {
          warnings.push(`Se excluyeron ${before - allRecipes.length} receta(s) contraindicada(s) por tus patologías.`);
        }
      }

      if (allRecipes.length === 0) {
        return res.status(200).json({
          message: "No hay recetas compatibles con tus patologías",
          warnings: ["Todas las recetas están contraindicadas para tus condiciones. Contacte al nutricionista."],
          plan: null,
        });
      }

      if (allRecipes.length < 3) {
        warnings.push(`Solo hay ${allRecipes.length} receta(s) compatibles. El plan tendrá poca variedad.`);
      }

      // Prioritize by macroType
      const macroType = profile.macroType || "BALANCED";
      const matching = allRecipes.filter(r => r.macroType === macroType);
      const weighted = matching.length > 0
        ? [...allRecipes, ...matching, ...matching]
        : allRecipes;

      if (matching.length === 0) {
        warnings.push(`No hay recetas del tipo ${macroType}. Se usaron recetas mixtas.`);
      }

      // Build 7-day plan
      const mealTypes = ["Desayuno", "Almuerzo", "Cena"];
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

      const planName = `Plan Semanal - ${macroType}`;
      const plan = await store.createPlan({
        userId: req.userId!, name: planName,
        macroType, meals,
      });

      const elapsed = Date.now() - startTime;
      log(`Plan generated in ${elapsed}ms with ${warnings.length} warning(s)`, "plans");

      res.status(201).json({ plan, warnings });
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

      // Enrich meals with recipe names
      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      const enrichedMeals = latestVersion
        ? (latestVersion.meals as any[]).map(m => ({
            ...m,
            recipe: recipeMap.get(m.recipeId) || null,
          }))
        : [];

      res.json({ ...plan, enrichedMeals });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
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
      const { age, sex, height, weight, activityLevel, goal, dietStyle, macroType, restrictions, allergies, conditions } = req.body;
      const profile = await store.upsertProfile({
        userId: clientId,
        age: age ? Number(age) : null,
        sex: sex || null,
        height: height ? Number(height) : null,
        weight: weight ? Number(weight) : null,
        activityLevel: activityLevel || null,
        goal: goal || null,
        dietStyle: dietStyle || null,
        macroType: macroType || null,
        restrictions: restrictions || [],
        allergies: allergies || [],
        conditions: conditions || [],
      });
      res.json(profile);
    } catch (err: any) {
      log(`Update client profile error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al actualizar perfil del cliente" });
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
    const startTime = Date.now();
    const MAX_TIME_MS = 10000;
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

      let allRecipes = await store.getAllRecipes();
      if (allRecipes.length === 0) {
        return res.status(400).json({ message: "No hay recetas en la base de datos", warnings: ["La base de datos no tiene recetas."] });
      }

      const userConditions = (profile.conditions as string[]) || [];
      if (userConditions.length > 0) {
        const before = allRecipes.length;
        allRecipes = allRecipes.filter(r =>
          !r.contraindicatedConditionIds.some((cId: string) => userConditions.includes(cId))
        );
        if (allRecipes.length < before) {
          warnings.push(`Se excluyeron ${before - allRecipes.length} receta(s) contraindicada(s) por las patologías del paciente.`);
        }
      }

      if (allRecipes.length === 0) {
        return res.status(200).json({
          message: "No hay recetas compatibles con las patologías del paciente",
          warnings: ["Todas las recetas están contraindicadas para las condiciones del paciente."],
          plan: null,
        });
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

      const mealTypes = ["Desayuno", "Almuerzo", "Cena"];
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

      const planName = `Plan Semanal - ${macroType} (${client.name})`;
      const plan = await store.createPlan({
        userId: clientId, name: planName,
        macroType, meals,
      });

      const elapsed = Date.now() - startTime;
      log(`B2B plan generated for client ${clientId} in ${elapsed}ms`, "plans");

      res.status(201).json({ plan, warnings });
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
