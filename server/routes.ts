import type { Express } from "express";
import { type Server } from "http";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import multer from "multer";
import { authMiddleware, requireRole, hashPassword, comparePassword, generateToken, setUserLookup, type AuthRequest } from "./auth";
import * as store from "./storage";
import { log } from "./index";
import { parseCsvBatch } from "./csv-import";
import { isValidCountryCode, getIngredientName, FEATURE_FLAG_PRESETS, FEATURE_FLAG_PRESET_KEYS, type FeatureFlagPreset } from "@shared/schema";
import { analyzeIngredients } from "./fridge-vision";
import { analyzeMealPhoto } from "./meal-vision";
import { openai } from "./replit_integrations/image/client";
import { calculateTargets, profileToTargetInputs, distributeMealTargets, type TargetResult, type MealSlotTargets } from "./tdee-engine";
import { resolveAndLinkIngredients } from "./ingredient-resolver";
import { ObjectStorageService } from "./replit_integrations/object_storage";

const uploadsDir = path.resolve(process.cwd(), 'public/uploads/recipes');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const objectStorageService = new ObjectStorageService();

const logosDir = path.resolve(process.cwd(), 'public/uploads/logos');
if (!fs.existsSync(logosDir)) {
  fs.mkdirSync(logosDir, { recursive: true });
}

function sanitizeStyleBlock(css: string): string {
  let clean = css;
  clean = clean.replace(/@import\b[^;]*/gi, '');
  clean = clean.replace(/expression\s*\([^)]*\)/gi, '');
  clean = clean.replace(/behavior\s*:[^;]*/gi, '');
  clean = clean.replace(/-moz-binding\s*:[^;]*/gi, '');
  clean = clean.replace(/url\s*\(\s*['"]?\s*javascript\s*:/gi, 'url(about:blank');
  clean = clean.replace(/url\s*\(\s*['"]?\s*data\s*:\s*text/gi, 'url(about:blank');
  return clean;
}

function sanitizeSvg(raw: string): string {
  let s = raw;
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  s = s.replace(/<iframe[\s\S]*?<\/iframe>/gi, '');
  s = s.replace(/<embed[\s\S]*?\/?\s*>/gi, '');
  s = s.replace(/<object[\s\S]*?<\/object>/gi, '');
  s = s.replace(/<animate[\s\S]*?\/?\s*>/gi, '');
  s = s.replace(/<animateTransform[\s\S]*?\/?\s*>/gi, '');
  s = s.replace(/<set[\s\S]*?\/?\s*>/gi, '');
  s = s.replace(/<handler[\s\S]*?<\/handler>/gi, '');
  s = s.replace(/on\w+\s*=\s*"[^"]*"/gi, '');
  s = s.replace(/on\w+\s*=\s*'[^']*'/gi, '');
  s = s.replace(/on\w+\s*=\s*[^\s>]*/gi, '');
  s = s.replace(/javascript\s*:/gi, '');
  s = s.replace(/data\s*:\s*text\/html/gi, '');
  s = s.replace(/data\s*:\s*image\/svg/gi, '');
  s = s.replace(/xlink:href\s*=\s*"(?!#)[^"]*"/gi, '');
  s = s.replace(/xlink:href\s*=\s*'(?!#)[^']*'/gi, '');
  s = s.replace(/href\s*=\s*"(?!#)[^"]*"/gi, '');
  s = s.replace(/href\s*=\s*'(?!#)[^']*'/gi, '');
  s = s.replace(/<style([\s\S]*?)>([\s\S]*?)<\/style>/gi, (_match, attrs, css) => {
    const cleanCss = sanitizeStyleBlock(css);
    return `<style${attrs}>${cleanCss}</style>`;
  });
  return s;
}

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, logosDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeName = `logo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 1 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/svg+xml'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permite formato PNG, JPG o SVG.'));
    }
  },
});

const recipeImageUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const safeName = `recipe_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Formato no permitido. Usa JPEG, PNG o WebP.'));
    }
  },
});

async function resolveClientAccess(clientId: string, coachUserId: string): Promise<{ client: any | null; isOrphaned: boolean; autoReassigned: boolean }> {
  const client = await store.getUserById(clientId);
  if (!client || client.role !== "B2C") return { client: null, isOrphaned: false, autoReassigned: false };

  if (client.coachId === coachUserId) {
    return { client, isOrphaned: false, autoReassigned: false };
  }

  const validCoach = await store.isValidCoach(client.coachId);
  if (!validCoach) {
    return { client, isOrphaned: true, autoReassigned: false };
  }

  return { client: null, isOrphaned: false, autoReassigned: false };
}

async function ensureClientAccess(clientId: string, coachUserId: string, autoReassign: boolean = false): Promise<{ client: any | null; reassigned: boolean }> {
  const { client, isOrphaned } = await resolveClientAccess(clientId, coachUserId);
  if (!client) return { client: null, reassigned: false };

  if (isOrphaned && autoReassign) {
    await store.reassignClient(clientId, coachUserId);
    log(`Auto-reassigned orphaned client ${clientId} to coach ${coachUserId}`, "b2b");
    const updated = await store.getUserById(clientId);
    return { client: updated || client, reassigned: true };
  }

  return { client, reassigned: false };
}

function getProfileMissingFields(profile: any): string[] {
  const missing: string[] = [];
  if (!profile?.country || typeof profile.country !== 'string' || profile.country.trim() === '') missing.push("País");
  if (!profile?.sex || (profile.sex !== 'M' && profile.sex !== 'F')) missing.push("Sexo");
  const age = Number(profile?.age);
  if (!age || age <= 0) missing.push("Edad");
  const height = Number(profile?.height);
  if (!height || height <= 0) missing.push("Estatura");
  const weight = Number(profile?.weight);
  if (!weight || weight <= 0) missing.push("Peso");
  const validGoals = ['LOSE_WEIGHT', 'MAINTAIN', 'GAIN_MUSCLE', 'fat_loss', 'maintenance', 'muscle_gain', 'recomposition'];
  if (!profile?.goal || !validGoals.includes(profile.goal)) missing.push("Objetivo");
  const validActivity = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE', 'sedentary', 'light', 'moderate', 'active', 'high'];
  if (!profile?.activityLevel || !validActivity.includes(profile.activityLevel)) missing.push("Nivel de actividad");
  const mealsPerDay = Number(profile?.mealsPerDay);
  if (!mealsPerDay || mealsPerDay <= 0) missing.push("Comidas por día");
  return missing;
}

function getCulturalExclusions(profile: any): { tag: string; reason: string }[] {
  const exclusions: { tag: string; reason: string }[] = [];
  if (profile?.noPork) exclusions.push({ tag: 'pork', reason: 'No cerdo' });
  if (profile?.noRedMeat) exclusions.push({ tag: 'redMeat', reason: 'No carne roja' });
  if (profile?.noLegumes) exclusions.push({ tag: 'legumes', reason: 'No legumbres' });
  if (profile?.spicy === false) exclusions.push({ tag: 'spicy', reason: 'Sin picante' });
  if (profile?.kosherRequired) exclusions.push({ tag: '_kosherRequired', reason: 'Kosher' });
  return exclusions;
}

function recipeViolatesPrefs(recipe: any, exclusions: { tag: string; reason: string }[]): string | null {
  const tags = (recipe.tags || {}) as Record<string, boolean>;
  for (const ex of exclusions) {
    if (ex.tag === '_kosherRequired') {
      if (!tags.isKosher) return ex.reason;
    } else {
      if (tags[ex.tag]) return ex.reason;
    }
  }
  return null;
}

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

  setUserLookup(store.getUserById);

  // ════════════════════════════════════════════
  // AUTH
  // ════════════════════════════════════════════
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { email, name, password, role, inviteToken } = req.body;
      if (!email || !password) return res.status(400).json({ message: "Email y contraseña son requeridos" });
      
      const existing = await store.getUserByEmail(email);
      if (existing) return res.status(409).json({ message: "Email ya registrado" });

      const userRole = role === "B2B" ? "B2B" : "B2C";

      let invitation: any = null;
      let inviteValid = false;
      let inviteWarning: string | undefined;
      if (inviteToken && userRole === "B2C") {
        invitation = await store.getInvitationByToken(inviteToken);
        if (!invitation) {
          inviteWarning = "Invitación no encontrada. Registro procesado como alta orgánica.";
        } else if (invitation.usedAt) {
          inviteWarning = "Esta invitación ya fue utilizada. Registro procesado como alta orgánica.";
          invitation = null;
        } else if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
          inviteWarning = "La invitación ha expirado. Registro procesado como alta orgánica.";
          invitation = null;
        } else {
          inviteValid = true;
        }
      }

      const user = await store.createUser({
        email,
        name: name || email.split("@")[0],
        password: hashPassword(password),
        role: userRole,
        adminVerified: userRole === "B2C" ? true : false,
        ...(inviteValid && invitation ? {
          coachId: invitation.nutritionistId,
          inviteToken: invitation.token,
        } : {}),
        ...(userRole === "B2C" && !inviteValid ? {
          pendingAdminAcceptance: true,
        } : {}),
      });

      if (inviteValid && invitation) {
        await store.markInvitationUsed(invitation.token, user.id);
        await store.createAlert({
          coachId: invitation.nutritionistId,
          clientId: user.id,
          type: "CLIENT_REGISTERED",
          title: "Nuevo cliente registrado",
          message: `${user.name} (${user.email}) se registró con tu invitación.`,
          severity: "info",
        });
        log(`User ${user.email} registered via invite from nutritionist ${invitation.nutritionistId}`, "auth");
      } else if (userRole === "B2C") {
        log(`User ${user.email} registered organically (pending admin acceptance)`, "auth");
      }

      const token = generateToken(user.id, user.role);
      res.status(201).json({
        token,
        user: {
          id: user.id, email: user.email, name: user.name, role: user.role,
          adminVerified: user.adminVerified ?? false,
          staffVerified: user.staffVerified ?? false,
        },
        pendingAdminVerification: userRole === "B2B",
        ...(inviteWarning ? { inviteWarning } : {}),
      });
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

      if (user.disabled) {
        const reason = user.disabledReason ? `: ${user.disabledReason}` : "";
        return res.status(403).json({ message: `Tu cuenta está deshabilitada${reason}`, code: "ACCOUNT_DISABLED" });
      }

      const token = generateToken(user.id, user.role);
      store.recordLogin(user.id).catch(() => {});
      res.json({
        token,
        user: {
          id: user.id, email: user.email, name: user.name, role: user.role,
          adminVerified: user.adminVerified ?? false,
          staffVerified: user.staffVerified ?? false,
          logoUrl: user.logoUrl || null,
          disabled: user.disabled ?? false,
        },
      });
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
      let trialDeadline: string | null = null;
      let accessExpired = false;
      if (user.role === "B2C" && !user.staffVerified && user.createdAt) {
        const accessHours = await store.getUnverifiedAccessHours();
        const deadline = new Date(user.createdAt.getTime() + accessHours * 60 * 60 * 1000);
        trialDeadline = deadline.toISOString();
        accessExpired = Date.now() > deadline.getTime();
      }
      let nutritionistLogoUrl: string | null = null;
      let nutritionistName: string | null = null;
      if (user.role === "B2C" && user.coachId) {
        const coach = await store.getUserById(user.coachId);
        if (coach) {
          nutritionistLogoUrl = coach.logoUrl || null;
          nutritionistName = coach.name || null;
        }
      }

      let featureFlags = null;
      if (user.role === "B2B") {
        featureFlags = await store.getFeatureFlags(user.id);
      }

      res.json({
        id: user.id, email: user.email, name: user.name, role: user.role,
        profileComplete: !!profile?.age,
        profile: profile || null,
        coachId: user.coachId || null,
        staffVerified: user.staffVerified ?? false,
        adminVerified: user.adminVerified ?? false,
        disabled: user.disabled ?? false,
        createdAt: user.createdAt ? user.createdAt.toISOString() : null,
        trialDeadline,
        accessExpired,
        logoUrl: user.logoUrl || null,
        nutritionistLogoUrl,
        nutritionistName,
        featureFlags,
      });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  async function checkVerification(req: AuthRequest, res: any): Promise<boolean> {
    if (req.userRole !== "B2C") return false;
    const user = await store.getUserById(req.userId!);
    if (!user || user.staffVerified) return false;
    if (!user.createdAt) return false;
    const accessHours = await store.getUnverifiedAccessHours();
    const deadline = new Date(user.createdAt.getTime() + accessHours * 60 * 60 * 1000);
    if (Date.now() > deadline.getTime()) {
      res.status(403).json({
        message: "Tu acceso temporal expiró. Esperá la validación del staff.",
        errorCode: "UNVERIFIED_EXPIRED",
      });
      return true;
    }
    return false;
  }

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

      const user = await store.getUserByEmail(email.toLowerCase().trim());
      if (!user) {
        return res.json({ message: "Si existe una cuenta con ese email, recibirás un enlace.", emailSent: false });
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await store.createPasswordResetToken(user.id, tokenHash, expiresAt);

      const protocol = req.headers['x-forwarded-proto'] || req.protocol;
      const resetUrl = `${protocol}://${req.get("host")}/auth/reset?token=${rawToken}`;
      log(`[RESET LINK] ${resetUrl}`, "auth");

      const { buildResetEmail, sendEmail } = await import('./email');
      const emailContent = buildResetEmail({ userName: user.name, resetLink: resetUrl });
      const result = await sendEmail({ to: user.email, ...emailContent });

      if (result.sent) {
        res.json({ message: "Te enviamos un enlace para restablecer tu contraseña.", emailSent: true });
      } else {
        res.json({
          message: "Modo demo: no se envía email. Usá el enlace de abajo.",
          emailSent: false,
          resetLink: resetUrl,
          emailError: result.error,
        });
      }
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

      const targetUser = await store.getUserById(resetToken.userId);
      await store.updateUser(resetToken.userId, { password: hashPassword(password) });
      await store.invalidateAllUserResetTokens(resetToken.userId);

      const ip = req.ip || req.socket.remoteAddress || "unknown";
      log(`[PASSWORD_CHANGE] target=${targetUser?.email || resetToken.userId} by=self ip=${ip}`, "auth");
      res.json({ message: "Contraseña actualizada correctamente" });
    } catch (err: any) {
      log(`Reset password error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al restablecer la contraseña" });
    }
  });

  app.post("/api/auth/change-password", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: "Contraseña actual y nueva son requeridas" });
      }
      if (newPassword.length < 8) {
        return res.status(400).json({ message: "La nueva contraseña debe tener al menos 8 caracteres" });
      }
      if (!/\d/.test(newPassword)) {
        return res.status(400).json({ message: "La nueva contraseña debe incluir al menos un número" });
      }

      const user = await store.getUserById(req.userId!);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });

      if (!comparePassword(currentPassword, user.password)) {
        return res.status(401).json({ message: "La contraseña actual es incorrecta" });
      }

      await store.updateUser(user.id, { password: hashPassword(newPassword) });
      await store.invalidateAllUserResetTokens(user.id);

      const ip = req.ip || req.socket.remoteAddress || "unknown";
      log(`[PASSWORD_CHANGE] target=${user.email} by=self (change-password) ip=${ip}`, "auth");

      res.json({ message: "Contraseña actualizada correctamente" });
    } catch (err: any) {
      log(`Change password error: ${err.message}`, "auth");
      res.status(500).json({ message: "Error al cambiar la contraseña" });
    }
  });

  // ════════════════════════════════════════════
  // PROFILE
  // ════════════════════════════════════════════
  app.get("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
    try {
      const profile = await store.getProfileByUserId(req.userId!);
      res.json(profile || null);
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.get("/api/profile/targets", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const profile = await store.getProfileByUserId(req.userId!);
      if (!profile) return res.status(404).json({ message: "Perfil no encontrado" });
      const inputs = profileToTargetInputs(profile);
      if (!inputs) return res.status(400).json({ message: "Datos insuficientes para calcular targets" });
      const targets = calculateTargets(inputs);
      res.json(targets);
    } catch (err: any) {
      res.status(500).json({ message: "Error al calcular targets" });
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

    const rawCountry = body.country && body.country !== '' ? body.country : "GLOBAL";
    if (!isValidCountryCode(rawCountry)) {
      return { error: `País no válido: ${rawCountry}` };
    }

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
        country: rawCountry,
        noPork: !!body.noPork,
        noRedMeat: !!body.noRedMeat,
        noLegumes: !!body.noLegumes,
        mate: !!body.mate,
        spicy: body.spicy !== false,
        kosherRequired: !!body.kosherRequired,
        bodyFatPercent: toReal(body.bodyFatPercent),
        leanMassKg: toReal(body.leanMassKg),
        bmrMeasured: toNum(body.bmrMeasured),
      },
    };
  }

  app.post("/api/profile", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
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
    if (await checkVerification(req, res)) return;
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
  // ════════════════════════════════════════════
  // UPLOADS
  // ════════════════════════════════════════════
  app.post("/api/uploads/recipe-image", authMiddleware, async (req: AuthRequest, res) => {
    try {
      if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ message: 'Solicitud inválida. Recargá la página y volvé a intentar.' });
      }
      const { name, size, contentType } = req.body;
      if (!name) {
        return res.status(400).json({ message: 'Falta el nombre del archivo.' });
      }
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (contentType && !allowed.includes(contentType)) {
        return res.status(400).json({ message: 'Formato no permitido. Usa JPEG, PNG o WebP.' });
      }
      if (size && size > 5 * 1024 * 1024) {
        return res.status(413).json({ message: 'El archivo excede el límite de 5 MB.' });
      }
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
      res.json({ uploadURL, objectPath, url: objectPath });
    } catch (error: any) {
      console.error("Error generating recipe image upload URL:", error);
      const detail = error?.message || '';
      if (detail.includes('PRIVATE_OBJECT_DIR not set') || detail.includes('PUBLIC_OBJECT_SEARCH_PATHS not set')) {
        return res.status(503).json({ message: 'Almacenamiento no configurado. Contacta al administrador.' });
      }
      res.status(500).json({ message: 'Error al generar URL de subida. Intenta de nuevo.' });
    }
  });

  app.post("/api/uploads/logo", authMiddleware, requireRole("B2B"), (req: AuthRequest, res) => {
    logoUpload.single('file')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ message: 'El archivo excede el límite de 1 MB.' });
        }
        return res.status(400).json({ message: err.message || 'Error al subir logo.' });
      }
      if (!req.file) {
        return res.status(400).json({ message: 'No se recibió ningún archivo.' });
      }
      try {
        if (req.file.mimetype === 'image/svg+xml') {
          const raw = fs.readFileSync(req.file.path, 'utf-8');
          if (!raw.includes('<svg')) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Archivo SVG inválido.' });
          }
          const clean = sanitizeSvg(raw);
          fs.writeFileSync(req.file.path, clean, 'utf-8');
        }
        const url = `/uploads/logos/${req.file.filename}`;
        const user = await store.getUserById(req.userId!);
        if (user?.logoUrl) {
          const oldPath = path.join(process.cwd(), 'public', user.logoUrl);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }
        await store.updateUser(req.userId!, { logoUrl: url });
        res.json({ url });
      } catch (e: any) {
        log(`Logo upload error: ${e.message}`, "express");
        res.status(500).json({ message: 'Error al procesar el logo.' });
      }
    });
  });

  app.delete("/api/uploads/logo", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (user?.logoUrl) {
        const oldPath = path.join(process.cwd(), 'public', user.logoUrl);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        await store.updateUser(req.userId!, { logoUrl: null });
      }
      res.json({ ok: true });
    } catch (e: any) {
      res.status(500).json({ message: 'Error al eliminar logo.' });
    }
  });

  // ════════════════════════════════════════════
  // RECIPES
  // ════════════════════════════════════════════
  app.get("/api/recipes", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user) return res.status(401).json({ message: "Usuario no encontrado" });

      if (user.role === 'ADMIN') {
        return res.json(await store.getAllRecipes());
      }
      if (user.role === 'B2B') {
        return res.json(await store.getRecipesForNutritionist(user.id));
      }
      const profile = await store.getProfileByUserId(user.id);
      return res.json(await store.getRecipesForPatient(profile?.coachId || user.coachId || null));
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener recetas" });
    }
  });

  app.post("/api/recipes", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos para crear recetas" });
      }
      const b = req.body;
      if (!b.name) return res.status(400).json({ message: "Nombre es requerido" });
      const isAdmin = user.role === 'ADMIN';
      const recipe = await store.createRecipe({
        name: b.name, description: b.description || "", calories: b.calories || 0,
        protein: b.protein || 0, carbs: b.carbs || 0, fat: b.fat || 0,
        macroType: b.macroType || "BALANCED", image: b.image,
        foodGroupIds: b.foodGroupIds || [], contraindicatedConditionIds: b.contraindicatedConditionIds || [],
        createdBy: req.userId,
        ownerNutritionistId: isAdmin ? null : req.userId,
        isGlobal: isAdmin ? (b.isGlobal !== false) : false,
        createdByRole: user.role,
        tags: b.tags || {},
        micronutrients: b.micronutrients || {},
        country: b.country || null,
        ingredients: await resolveAndLinkIngredients(b.ingredients || [], { ownerNutritionistId: isAdmin ? null : req.userId }),
        servingGrams: b.servingGrams || 100,
        nutriSource: b.nutriSource || null,
        dataComplete: b.dataComplete ?? false,
        steps: b.steps || [],
        prepTimeMin: b.prepTimeMin ?? null,
        difficulty: b.difficulty || null,
        batchCookingNotes: b.batchCookingNotes || null,
        localReplacements: b.localReplacements || [],
        pathologyChecks: b.pathologyChecks || {},
        mealSlot: b.mealSlot || null,
      });
      res.status(201).json(recipe);
    } catch (err: any) {
      log(`Create recipe error: ${err.message}`, "recipes");
      res.status(500).json({ message: "Error al crear receta" });
    }
  });

  app.put("/api/recipes/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos" });
      }
      const existing = await store.getRecipeById(req.params.id as string);
      if (!existing) return res.status(404).json({ message: "Receta no encontrada" });

      if (user.role === 'B2B') {
        if (existing.isGlobal || existing.ownerNutritionistId !== user.id) {
          return res.status(403).json({ message: "No podés editar recetas globales o de otro nutricionista" });
        }
      }
      if (user.role === 'ADMIN' && !existing.isGlobal && existing.ownerNutritionistId && existing.ownerNutritionistId !== user.id) {
        return res.status(403).json({ message: "Esta receta pertenece a otro nutricionista" });
      }
      const b = req.body;
      const recipe = await store.updateRecipe(req.params.id as string, {
        name: b.name, description: b.description || "", calories: b.calories || 0,
        protein: b.protein || 0, carbs: b.carbs || 0, fat: b.fat || 0,
        macroType: b.macroType || "BALANCED", image: b.image,
        foodGroupIds: b.foodGroupIds || [], contraindicatedConditionIds: b.contraindicatedConditionIds || [],
        tags: b.tags || {},
        micronutrients: b.micronutrients || {},
        country: b.country !== undefined ? (b.country || null) : undefined,
        ingredients: await resolveAndLinkIngredients(b.ingredients || [], { ownerNutritionistId: existing.ownerNutritionistId }),
        servingGrams: b.servingGrams || 100,
        nutriSource: b.nutriSource || null,
        dataComplete: b.dataComplete ?? false,
        steps: b.steps || [],
        prepTimeMin: b.prepTimeMin ?? null,
        difficulty: b.difficulty || null,
        batchCookingNotes: b.batchCookingNotes || null,
        localReplacements: b.localReplacements || [],
        pathologyChecks: b.pathologyChecks || {},
        mealSlot: b.mealSlot || null,
      });
      res.json(recipe);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar receta" });
    }
  });

  app.patch("/api/recipes/:id/image", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos" });
      }
      const existing = await store.getRecipeById(req.params.id as string);
      if (!existing) return res.status(404).json({ message: "Receta no encontrada" });

      if (user.role === 'B2B') {
        if (existing.isGlobal || existing.ownerNutritionistId !== user.id) {
          return res.status(403).json({ message: "No podés editar recetas globales o de otro nutricionista" });
        }
      }
      if (user.role === 'ADMIN' && !existing.isGlobal && existing.ownerNutritionistId && existing.ownerNutritionistId !== user.id) {
        return res.status(403).json({ message: "Esta receta pertenece a otro nutricionista" });
      }

      const { image } = req.body;
      if (!image || typeof image !== 'string') {
        return res.status(400).json({ message: "Se requiere un campo 'image' válido" });
      }

      await store.updateRecipeImage(req.params.id as string, image);
      res.json({ success: true, image });
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar imagen" });
    }
  });

  app.delete("/api/recipes/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos" });
      }
      const existing = await store.getRecipeById(req.params.id as string);
      if (!existing) return res.status(404).json({ message: "Receta no encontrada" });
      if (user.role === 'B2B' && (existing.isGlobal || existing.ownerNutritionistId !== user.id)) {
        return res.status(403).json({ message: "No podés eliminar recetas globales o de otro nutricionista" });
      }
      if (user.role === 'ADMIN' && !existing.isGlobal && existing.ownerNutritionistId && existing.ownerNutritionistId !== user.id) {
        return res.status(403).json({ message: "Esta receta pertenece a otro nutricionista" });
      }
      await store.deleteRecipe(req.params.id as string);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar receta" });
    }
  });

  // ════════════════════════════════════════════
  // INGREDIENT CATALOG
  // ════════════════════════════════════════════
  app.get("/api/ingredients", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user) return res.status(401).json({ message: "No autenticado" });
      const withCount = req.query.withCount === "true";
      if (withCount) {
        const data = await store.getIngredientCatalogWithRecipeCount();
        return res.json(data);
      }
      if (user.role === "B2B") {
        const data = await store.getIngredientCatalogByScope({ ownerId: user.id });
        return res.json(data);
      }
      const data = await store.getAllIngredientCatalog();
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener ingredientes" });
    }
  });

  app.get("/api/ingredients/search", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const q = (req.query.q as string || '').trim();
      if (q.length < 2) return res.json([]);
      const user = await store.getUserById(req.userId!);
      const results = await store.searchIngredientCatalog(q, { ownerId: user?.role === 'B2B' ? user.id : undefined });
      res.json(results);
    } catch (err: any) {
      res.status(500).json({ message: "Error al buscar ingredientes" });
    }
  });

  app.get("/api/ingredients/:id/recipes", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user) return res.status(401).json({ message: "No autenticado" });
      const allCatalog = await store.getAllIngredientCatalog();
      const entry = allCatalog.find(e => e.id === req.params.id);
      if (!entry) return res.status(404).json({ message: "Ingrediente no encontrado" });

      const allRecipes = await store.getAllRecipes();
      const canonical = entry.canonicalName.toLowerCase();
      const aliases = ((entry.aliases || []) as string[]).map(a => a.toLowerCase());
      const allNames = [canonical, ...aliases];

      const matching = allRecipes.filter(r => {
        const ings = (r.ingredients || []) as Array<{ name: string; canonicalId?: string }>;
        return ings.some(i => {
          if (i.canonicalId === entry.id) return true;
          const n = i.name.toLowerCase();
          return allNames.some(a => n.includes(a) || a.includes(n));
        });
      });

      res.json(matching.map(r => ({ id: r.id, name: r.name, calories: r.calories, macroType: r.macroType, country: r.country })));
    } catch (err: any) {
      res.status(500).json({ message: "Error al buscar recetas" });
    }
  });

  // ════════════════════════════════════════════
  // CSV IMPORT
  // ════════════════════════════════════════════
  app.post("/api/recipes/import-csv/preview", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { csvText, country } = req.body;
      if (!csvText || typeof csvText !== "string") {
        return res.status(400).json({ message: "csvText es requerido" });
      }
      const result = parseCsvBatch(csvText, country || "GLOBAL");
      res.json(result);
    } catch (err: any) {
      log(`CSV preview error: ${err.message}`, "csv-import");
      res.status(500).json({ message: "Error al parsear CSV" });
    }
  });

  app.post("/api/recipes/import-csv/commit", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos" });
      }
      const { csvText, country } = req.body;
      if (!csvText || typeof csvText !== "string") {
        return res.status(400).json({ message: "csvText es requerido" });
      }
      const isAdmin = user.role === 'ADMIN';
      const result = parseCsvBatch(csvText, country || "GLOBAL");
      const created: any[] = [];
      const skipped: { rowNumber: number; title: string; reason: string }[] = [];
      const errors: string[] = [];
      for (const row of result.rows) {
        if (row.errors.length > 0) {
          skipped.push({ rowNumber: row.rowNumber, title: row.title, reason: row.errors.join("; ") });
          continue;
        }
        if (!row.recipe) {
          skipped.push({ rowNumber: row.rowNumber, title: row.title, reason: "Receta no parseada" });
          continue;
        }
        if (!row.mealSlot) {
          skipped.push({ rowNumber: row.rowNumber, title: row.title, reason: `Tipo de comida no reconocido` });
          continue;
        }
        try {
          const linkedIngredients = await resolveAndLinkIngredients(
            row.recipe.ingredients || [],
            { ownerNutritionistId: isAdmin ? null : req.userId }
          );
          const recipe = await store.createRecipe({
            ...row.recipe,
            ingredients: linkedIngredients,
            foodGroupIds: [],
            contraindicatedConditionIds: [],
            createdBy: req.userId,
            ownerNutritionistId: isAdmin ? null : req.userId,
            isGlobal: isAdmin,
            createdByRole: user.role,
          });
          created.push({ rowNumber: row.rowNumber, title: row.title, id: recipe?.id });
        } catch (err: any) {
          errors.push(`Fila ${row.rowNumber} (${row.title}): ${err.message}`);
        }
      }
      res.json({
        imported: created.length,
        total: result.totalRecipes,
        skipped: skipped.length,
        skippedRows: skipped,
        created,
        errors: [...result.globalErrors, ...errors],
        warnings: result.globalWarnings,
      });
    } catch (err: any) {
      log(`CSV commit error: ${err.message}`, "csv-import");
      res.status(500).json({ message: "Error al importar CSV" });
    }
  });

  app.get("/api/recipes/export-csv", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { country, owner } = req.query;
      const allRecipes = await store.getAllRecipes();

      let filtered = allRecipes;
      if (country && typeof country === "string" && country !== "ALL") {
        filtered = filtered.filter(r => (r.country || "").toUpperCase() === country.toUpperCase());
      }
      if (owner === "global") {
        filtered = filtered.filter(r => r.isGlobal);
      } else if (owner && typeof owner === "string" && owner !== "ALL") {
        filtered = filtered.filter(r => r.ownerNutritionistId === owner);
      }

      const { getMacroTypeLabel, MACRO_TYPE_LABELS } = await import("@shared/schema");

      const headers = [
        "Nombre", "Tipo", "Kcal", "Proteina_g", "Carbos_g", "Grasas_g", "Fibra_g",
        "Hierro_mg", "Calcio_mg", "Potasio_mg", "Magnesio_mg", "Zinc_mg", "Sodio_mg",
        "Vit_A_UI", "Vit_C_mg", "Vit_D_mcg", "Vit_E_mg", "Vit_K_mcg",
        "B1_mg", "B2_mg", "B3_mg", "B6_mg", "B12_mcg", "Folato_mcg", "Omega_3_g", "Colesterol_mg",
        "Sin_gluten", "Sin_lactosa", "Es_pescado", "Es_marisco",
        "No_apto_diverticulos", "Contiene_cerdo", "Es_pollo", "Carne_roja",
        "Legumbres", "Picante", "Es_kosher",
        "No_apta_para_diabetes_tipo2", "No_apta_para_hipertension",
        "No_apta_para_celiaquia", "No_apta_para_intolerancia_lactosa", "No_apta_para_hiperuricemia_gota",
        "Ingredientes_grupo", "Pasos", "Tiempo", "Dificultad", "Batch_cooking", "Reemplazos",
        "Pais", "Tipo de Macros",
      ];

      const boolField = (val: boolean | undefined) => val ? "SI" : "NO";
      const escapeCsv = (val: string) => {
        if (!val) return "";
        if (val.includes(",") || val.includes('"') || val.includes("\n")) {
          return '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      };

      const mealSlotLabels: Record<string, string> = {
        desayuno: "Desayuno", almuerzo: "Almuerzo", cena: "Cena", merienda: "Merienda",
      };

      const rows = filtered.map(r => {
        const tags = (r.tags || {}) as any;
        const micro = (r.micronutrients || {}) as any;
        const pathology = (r.pathologyChecks || {}) as any;
        const ings = (r.ingredients || []) as Array<{ name: string; quantity?: number; unit?: string; foodGroup?: string }>;
        const steps = (r.steps || []) as string[];
        const replacements = (r.localReplacements || []) as Array<{ ingredient: string; replacement: string; country: string }>;

        const ingredientsStr = ings.map(i => {
          const qty = i.quantity ? `${i.quantity}${i.unit || "g"}` : "";
          const fg = i.foodGroup ? ` (${i.foodGroup})` : "";
          return `${qty} ${i.name}${fg}`.trim();
        }).join("; ");

        const stepsStr = steps.map((s, i) => `${i + 1}. ${s}`).join("; ");
        const replacementsStr = replacements.map(r => `${r.ingredient}→${r.replacement} (${r.country})`).join("; ");

        return [
          escapeCsv(r.name),
          escapeCsv(mealSlotLabels[r.mealSlot || ""] || r.mealSlot || ""),
          r.calories || 0,
          r.protein || 0,
          r.carbs || 0,
          r.fat || 0,
          micro.fiber || 0,
          micro.iron || 0,
          micro.calcium || 0,
          micro.potassium || 0,
          micro.magnesium || 0,
          micro.zinc || 0,
          micro.sodium || 0,
          micro.vitA || 0,
          micro.vitC || 0,
          micro.vitD || 0,
          micro.vitE || 0,
          micro.vitK || 0,
          micro.vitB1 || 0,
          micro.vitB2 || 0,
          micro.vitB3 || 0,
          micro.vitB6 || 0,
          micro.vitB12 || 0,
          micro.folate || 0,
          micro.omega3 || 0,
          micro.cholesterol || 0,
          boolField(tags.glutenFree),
          boolField(tags.lactoseFree),
          boolField(tags.isFish),
          boolField(tags.isSeafood),
          boolField(tags.notForDiverticulosis),
          boolField(tags.pork),
          boolField(tags.isPollo),
          boolField(tags.redMeat),
          boolField(tags.legumes),
          boolField(tags.spicy),
          boolField(tags.isKosher),
          boolField(pathology.notForDiabetes2),
          boolField(pathology.notForHypertension),
          boolField(pathology.notForCeliac),
          boolField(pathology.notForLactoseIntolerance),
          boolField(pathology.notForGout),
          escapeCsv(ingredientsStr),
          escapeCsv(stepsStr),
          escapeCsv(r.prepTimeMin ? `${r.prepTimeMin} min` : ""),
          escapeCsv(r.difficulty || ""),
          escapeCsv(r.batchCookingNotes || ""),
          escapeCsv(replacementsStr),
          escapeCsv(r.country || ""),
          escapeCsv(getMacroTypeLabel(r.macroType)),
        ].join(",");
      });

      const csv = "\uFEFF" + headers.join(",") + "\n" + rows.join("\n");
      const countryLabel = country && country !== "ALL" ? `_${country}` : "";
      const ownerLabel = owner === "global" ? "_global" : owner && owner !== "ALL" ? `_owner` : "";
      const filename = `wizfood_recetas_backup${countryLabel}${ownerLabel}_${new Date().toISOString().slice(0, 10)}.csv`;

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err: any) {
      log(`CSV export error: ${err.message}`, "csv-export");
      res.status(500).json({ message: "Error al exportar CSV" });
    }
  });

  app.post("/api/recipes/:id/duplicate", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.userId!);
      if (!user || (user.role !== 'B2B' && user.role !== 'ADMIN')) {
        return res.status(403).json({ message: "Sin permisos" });
      }
      const original = await store.getRecipeById(req.params.id as string);
      if (!original) return res.status(404).json({ message: "Receta no encontrada" });

      const targetCountry = req.body?.country || original.country || null;
      const copyImage = req.body?.copyImage !== false;

      const copy = await store.createRecipe({
        name: `${original.name} (copia)`,
        description: original.description,
        calories: original.calories,
        protein: original.protein,
        carbs: original.carbs,
        fat: original.fat,
        macroType: original.macroType,
        image: copyImage ? (original.image || undefined) : undefined,
        foodGroupIds: original.foodGroupIds || [],
        contraindicatedConditionIds: original.contraindicatedConditionIds || [],
        createdBy: req.userId,
        ownerNutritionistId: user.role === 'ADMIN' ? null : req.userId,
        isGlobal: user.role === 'ADMIN',
        createdByRole: user.role,
        tags: (original.tags as Record<string, boolean>) || {},
        micronutrients: original.micronutrients || {},
        country: targetCountry,
        ingredients: original.ingredients || [],
        servingGrams: original.servingGrams || 100,
        nutriSource: original.nutriSource || null,
        dataComplete: original.dataComplete ?? false,
        steps: original.steps || [],
        prepTimeMin: original.prepTimeMin ?? null,
        difficulty: original.difficulty || null,
        batchCookingNotes: original.batchCookingNotes || null,
        localReplacements: original.localReplacements || [],
        pathologyChecks: (original.pathologyChecks as Record<string, boolean>) || {},
        mealSlot: original.mealSlot || null,
      });
      res.status(201).json(copy);
    } catch (err: any) {
      log(`Duplicate recipe error: ${err.message}`, "recipes");
      res.status(500).json({ message: "Error al duplicar receta" });
    }
  });

  // ════════════════════════════════════════════
  // CHECK-INS (B2C)
  // ════════════════════════════════════════════
  app.get("/api/check-ins", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
    try {
      const checkIns = await store.getCheckInsByUser(req.userId!);
      res.json(checkIns);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins" });
    }
  });

  app.post("/api/check-ins", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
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
    if (await checkVerification(req, res)) return;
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
    if (await checkVerification(req, res)) return;
    try {
      await store.deleteCheckIn(req.params.id as string, req.userId!);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar check-in" });
    }
  });

  // ─── WEEKLY CHECK-INS (B2C) ───
  app.get("/api/weekly-checkins", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const checkins = await store.getRecentWeeklyCheckins(req.userId!, 12);
      res.json(checkins);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins semanales" });
    }
  });

  app.post("/api/weekly-checkins", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { weekStart, weightEntries, hunger, energy, notes } = req.body;
      if (!weekStart) return res.status(400).json({ message: "weekStart requerido" });

      const weights = Array.isArray(weightEntries) ? weightEntries.map(Number).filter(w => w > 0) : [];
      const weightAvg = weights.length > 0 ? Math.round((weights.reduce((a, b) => a + b, 0) / weights.length) * 10) / 10 : null;

      const existing = await store.getWeeklyCheckinByWeek(req.userId!, weekStart);
      if (existing) {
        const updated = await store.updateWeeklyCheckin(existing.id, req.userId!, {
          weightEntries: weights,
          weightAvg,
          hunger: hunger != null ? Number(hunger) : undefined,
          energy: energy != null ? Number(energy) : undefined,
          notes: notes || undefined,
        });
        return res.json(updated);
      }

      const checkin = await store.createWeeklyCheckin({
        userId: req.userId!,
        weekStart,
        weightEntries: weights,
        weightAvg,
        hunger: hunger != null ? Number(hunger) : null,
        energy: energy != null ? Number(energy) : null,
        adherencePct: null,
        notes: notes || null,
      });

      // Auto-adjust evaluation
      const recentCheckins = await store.getRecentWeeklyCheckins(req.userId!, 4);
      const profile = await store.getProfileByUserId(req.userId!);
      let recommendation = null;
      if (profile) {
        const { evaluateAutoAdjust } = await import("./auto-adjust");
        const currentKcal = profile.lastTargetKcal ?? 0;
        recommendation = evaluateAutoAdjust(recentCheckins as any, currentKcal, profile.goal || '');
      }

      res.json({ checkin, recommendation });
    } catch (err: any) {
      log(`Weekly checkin error: ${err.message}`, "checkins");
      res.status(500).json({ message: "Error al registrar check-in semanal" });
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

  interface BatchResult {
    pools: Record<string, any[]>;
    insufficientSlots: { slot: string; available: number; needed: number }[];
  }

  function selectBatchRecipes(allRecipes: any[], macroType: string, warnings: string[], mealSlotTypes: string[]): BatchResult | null {
    const bySlot = (slot: string) => {
      const slotKey = slot.toLowerCase().replace(/\s+/g, '').replace(/merienda2?/i, 'merienda');
      return allRecipes.filter(r => {
        const rSlot = (r.mealSlot || '').toLowerCase();
        return rSlot === slotKey;
      });
    };
    const fallbackPool = allRecipes.filter(r => !r.mealSlot);

    const preferMacro = (pool: any[]) => {
      const matching = pool.filter(r => r.macroType === macroType);
      return matching.length > 0 ? matching : pool;
    };

    const shuffleArray = (arr: any[]) => {
      const result = [...arr];
      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    };

    const dedupeById = (arr: any[]): any[] => {
      const seen = new Set<string>();
      return arr.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; });
    };

    const uniqueSlots = [...new Set(mealSlotTypes)];
    const pools: Record<string, any[]> = {};
    const insufficientSlots: BatchResult['insufficientSlots'] = [];

    for (const slot of uniqueSlots) {
      const slotPool = bySlot(slot);
      const combined = dedupeById([...preferMacro(slotPool.length > 0 ? slotPool : fallbackPool), ...slotPool, ...fallbackPool]);
      const shuffled = shuffleArray(combined);

      if (shuffled.length === 0) {
        warnings.push(`No hay recetas disponibles para ${slot}.`);
        return null;
      }

      pools[slot] = shuffled;

      if (shuffled.length < 7) {
        insufficientSlots.push({ slot, available: shuffled.length, needed: 7 });
      }
    }

    return { pools, insufficientSlots };
  }

  function computeTargetsForProfile(profile: any, warnings: string[]): TargetResult | null {
    const inputs = profileToTargetInputs(profile);
    if (!inputs) {
      warnings.push("Datos insuficientes para calcular targets (falta sex/age/height/weight).");
      return null;
    }
    const targets = calculateTargets(inputs);
    const bmrSource = inputs.bmrMeasured ? "medido" : "Mifflin-St Jeor";
    warnings.push(`BMR ${bmrSource}: ${targets.bmr} kcal → TDEE: ${targets.tdee} kcal → Target: ${targets.targetKcal} kcal.`);
    warnings.push(`Macros: P ${targets.proteinG}g / C ${targets.carbsG}g / F ${targets.fatG}g.`);
    return targets;
  }

  async function generatePlanForProfile(profile: any, userId: string, planNameSuffix: string, warnings: string[], coachId?: string | null) {
    const startTime = Date.now();
    const MAX_TIME_MS = 10000;

    let allRecipes = coachId
      ? await store.getRecipesForPatient(coachId)
      : await store.getRecipesForPatient(null);
    if (allRecipes.length === 0) {
      return { error: "No hay recetas en la base de datos", warnings: ["No hay recetas disponibles."] };
    }

    const userCountry = profile.country || null;
    if (!userCountry || userCountry === "GLOBAL") {
      return { error: "El paciente no tiene país configurado. Completá su perfil antes de generar un plan.", warnings: ["País es obligatorio para generar un plan."], requiresCountry: true };
    }
    const countryRecipes = allRecipes.filter(r => r.country === userCountry);
    const excludedCount = allRecipes.length - countryRecipes.length;
    if (excludedCount > 0) {
      warnings.push(`Se excluyeron ${excludedCount} receta(s) de otros países o globales (solo se usan recetas de ${userCountry}).`);
    }
    allRecipes = countryRecipes;
    if (allRecipes.length === 0) {
      return { error: `No hay recetas registradas para ${userCountry}. Importá recetas para ese país antes de generar un plan.`, warnings: [`No hay recetas para ${userCountry}.`] };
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

    const exclusions = getCulturalExclusions(profile);
    if (exclusions.length > 0) {
      const before = allRecipes.length;
      allRecipes = allRecipes.filter(r => !recipeViolatesPrefs(r, exclusions));
      if (allRecipes.length < before) {
        warnings.push(`Se excluyeron ${before - allRecipes.length} receta(s) por preferencias culturales.`);
      }
    }

    if (allRecipes.length === 0) {
      return { error: null, plan: null, warnings: ["Todas las recetas están contraindicadas."] };
    }

    if (allRecipes.length < 3) {
      warnings.push(`Solo hay ${allRecipes.length} receta(s) compatibles. El plan tendrá poca variedad.`);
    }

    const macroType = profile.macroType || "BALANCED";

    const targets = computeTargetsForProfile(profile, warnings);
    const dailyCalories = targets?.targetKcal ?? 0;

    const profileMealsPerDay = Number(profile.mealsPerDay) || 4;
    const mealSlots = targets
      ? distributeMealTargets(targets, profileMealsPerDay)
      : null;

    const mealSlotTypes = mealSlots
      ? mealSlots.map(s => s.type)
      : getMealTypesForCount(profileMealsPerDay);

    const batch = selectBatchRecipes(allRecipes, macroType, warnings, mealSlotTypes);
    if (!batch) {
      return { error: null, plan: null, warnings };
    }

    const computePrescribedGrams = (recipe: any, slotKcal: number) => {
      const servBase = recipe.servingGrams || 100;
      if (slotKcal > 0 && recipe.calories > 0) {
        return Math.max(50, Math.min(Math.round((slotKcal / recipe.calories) * servBase), 800));
      }
      return servBase;
    };

    const totalUniqueRecipes = new Set(Object.values(batch.pools).flatMap(p => p.map(r => r.id))).size;
    warnings.push(`Batch: ${totalUniqueRecipes} recetas únicas seleccionadas (repeatPattern=round_robin).`);

    if (batch.insufficientSlots.length > 0) {
      const slotDetails = batch.insufficientSlots
        .map(s => `${s.slot}: ${s.available} disponibles / ${s.needed} necesarias`)
        .join('; ');
      warnings.push(`⚠️ RECETAS REPETIDAS: No hay suficientes recetas únicas para ${userCountry}. Se alternaron recetas en modo round-robin. Detalle: ${slotDetails}. Importá más recetas para mejorar la variedad.`);
      log(`Round-robin fill for ${userCountry}: ${slotDetails}`, "plans");
    }

    const slotCounters: Record<string, number> = {};
    for (const t of mealSlotTypes) slotCounters[t] = 0;

    const meals: import("@shared/schema").PlanMealData[] = [];

    for (let day = 1; day <= 7; day++) {
      if (Date.now() - startTime > MAX_TIME_MS) {
        warnings.push(`Timeout: se generaron solo ${day - 1} días.`);
        break;
      }

      if (mealSlots) {
        for (const slot of mealSlots) {
          const pool = batch.pools[slot.type];
          const idx = slotCounters[slot.type]++;
          const recipe = pool[idx % pool.length];
          const isRepeated = idx >= pool.length;
          meals.push({
            day,
            type: slot.type,
            recipeId: recipe.id,
            prescribedGrams: computePrescribedGrams(recipe, slot.prescribedKcal),
            prescribedKcal: slot.prescribedKcal,
            prescribedProteinG: slot.prescribedProteinG,
            prescribedCarbsG: slot.prescribedCarbsG,
            prescribedFatG: slot.prescribedFatG,
            status: "PENDING" as const,
            ...(isRepeated ? { repeated: true, repeatedReason: "INSUFFICIENT_LIBRARY" as const } : {}),
          });
        }
      } else {
        const fallbackSlotKcal = dailyCalories > 0 ? Math.round(dailyCalories / mealSlotTypes.length) : 0;
        for (const slotType of mealSlotTypes) {
          const pool = batch.pools[slotType];
          const idx = slotCounters[slotType]++;
          const recipe = pool[idx % pool.length];
          const isRepeated = idx >= pool.length;
          meals.push({
            day,
            type: slotType,
            recipeId: recipe.id,
            prescribedGrams: computePrescribedGrams(recipe, fallbackSlotKcal),
            status: "PENDING" as const,
            ...(isRepeated ? { repeated: true, repeatedReason: "INSUFFICIENT_LIBRARY" as const } : {}),
          });
        }
      }
    }

    const macrosApprox = targets ? {
      dailyCalories: targets.targetKcal,
      proteinG: targets.proteinG,
      carbsG: targets.carbsG,
      fatG: targets.fatG,
      bmr: targets.bmr,
      tdee: targets.tdee,
      mealDistribution: mealSlots,
    } : undefined;

    if (targets) {
      try {
        await store.updateProfileTargets(userId, {
          computedBmr: targets.bmr,
          computedTdee: targets.tdee,
          lastTargetKcal: targets.targetKcal,
          lastMacros: { proteinG: targets.proteinG, carbsG: targets.carbsG, fatG: targets.fatG },
        });
      } catch (e) {
        warnings.push("No se pudieron guardar los targets en el perfil.");
      }
    }

    const totalPlans = await store.countTotalPlansByUser(userId);
    const planNumber = totalPlans + 1;
    const now = new Date();
    const dateStr = now.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
    const planName = `Plan #${planNumber} - ${dateStr} ${timeStr}${planNameSuffix}`;
    const plan = await store.createPlan({
      userId, name: planName,
      macroType, meals,
      ...(targets ? {
        targetKcal: targets.targetKcal,
        targetProteinG: targets.proteinG,
        targetCarbsG: targets.carbsG,
        targetFatG: targets.fatG,
        kcalTolerancePct: targets.kcalTolerancePct,
        proteinTolerancePct: targets.proteinTolerancePct,
        carbTolerancePct: targets.carbTolerancePct,
        fatTolerancePct: targets.fatTolerancePct,
      } : {}),
    });

    return { error: null, plan, warnings, macrosApprox };
  }

  // ════════════════════════════════════════════
  // PLAN GENERATOR (B2C)
  // ════════════════════════════════════════════
  app.post("/api/plans/generate", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
    const warnings: string[] = [];
    try {
      log(`Plan generation started for user ${req.userId}`, "plans");
      const profile = await store.getProfileByUserId(req.userId!);
      if (!profile) {
        return res.status(400).json({ message: "Perfil incompleto", errorCode: "PROFILE_INCOMPLETE", missingFields: ["País", "Sexo", "Edad", "Estatura", "Peso", "Objetivo", "Nivel de actividad", "Comidas por día"] });
      }

      const missingFields = getProfileMissingFields(profile);
      if (missingFields.length > 0) {
        return res.status(400).json({ message: "Perfil incompleto", errorCode: "PROFILE_INCOMPLETE", missingFields });
      }

      const firstDay = await store.isFirstDayUser(req.userId!);
      if (firstDay) {
        const plansToday = await store.countPlansToday(req.userId!);
        if (plansToday >= 2) {
          return res.status(429).json({
            message: "Alcanzaste el máximo de 2 planes para tu primer día. Probá mañana.",
            errorCode: "DAILY_PLAN_LIMIT",
            plansToday,
          });
        }
      } else {
        const plansThisWeek = await store.countPlansInLastDays(req.userId!, 7);
        if (plansThisWeek >= 1) {
          return res.status(429).json({
            message: "Solo podés generar 1 plan por semana. Esperá 7 días desde tu último plan o pedí supervisión a tu nutricionista.",
            errorCode: "WEEKLY_PLAN_LIMIT",
            plansThisWeek,
          });
        }
      }

      const mode: "instant" | "supervised" = req.body?.mode === "supervised" ? "supervised" : "instant";

      const planUser = await store.getUserById(req.userId!);
      const result = await generatePlanForProfile(profile, req.userId!, "", warnings, planUser?.coachId || null);
      if (result.error) {
        return res.status(400).json({ message: result.error, warnings: result.warnings });
      }
      if (!result.plan) {
        return res.status(200).json({ plan: null, warnings: result.warnings });
      }

      const enrichPlanResponse = async (planObj: any) => {
        const fullPlan = await store.getPlanById(planObj.id);
        if (!fullPlan) return planObj;
        const allRecipes = await store.getAllRecipes();
        const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
        const latestVersion = fullPlan.versions.sort((a, b) => b.version - a.version)[0];
        const enrichedMeals = latestVersion
          ? (latestVersion.meals as any[]).map(m => ({
              ...m,
              recipe: recipeMap.get(m.recipeId) || null,
            }))
          : [];
        return { ...planObj, enrichedMeals };
      };

      if (mode === "supervised") {
        const user = planUser;
        if (!user?.coachId) {
          const fallbackPlan = await store.updatePlanStatus(result.plan.id, "APPROVED");
          log(`Supervised requested but no coach. Falling back to instant.`, "plans");
          const enriched = await enrichPlanResponse(fallbackPlan);
          return res.status(201).json({ plan: enriched, warnings: [...result.warnings, "No tienes nutricionista asignado. El plan fue generado como instantáneo."], macrosApprox: result.macrosApprox, fallbackToInstant: true });
        }
        const updatedPlan = await store.updatePlanStatus(result.plan.id, "PENDING_REVIEW");
        await store.createReviewTask({
          planId: result.plan.id,
          clientId: req.userId!,
          nutritionistId: user.coachId,
          status: "UNREAD",
          type: "PLAN_REVIEW",
        });
        log(`Plan submitted for review (supervised mode), coachId=${user.coachId}`, "plans");
        const enriched = await enrichPlanResponse(updatedPlan);
        return res.status(201).json({ plan: enriched, warnings: result.warnings, macrosApprox: result.macrosApprox });
      } else {
        const updatedPlan = await store.updatePlanStatus(result.plan.id, "APPROVED");
        log(`Plan generated with ${warnings.length} warning(s) (instant mode)`, "plans");
        const enriched = await enrichPlanResponse(updatedPlan);
        return res.status(201).json({ plan: enriched, warnings: result.warnings, macrosApprox: result.macrosApprox });
      }
    } catch (err: any) {
      log(`Plan generation error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al generar plan", warnings });
    }
  });

  app.get("/api/plans", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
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
    if (await checkVerification(req, res)) return;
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
    if (await checkVerification(req, res)) return;
    try {
      const { day, mealType, completed, gramsConsumed, feedback, portionUnit, portionQty } = req.body;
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
        portionUnit: portionUnit !== undefined ? (portionUnit || null) : undefined,
        portionQty: portionQty !== undefined ? toReal(portionQty) : undefined,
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

      const altUser = await store.getUserById(req.userId!);
      const allRecipes = await store.getRecipesForPatient(altUser?.coachId || null);

      const profile = await store.getProfileByUserId(req.userId!);
      const userConditions = (profile?.conditions as string[]) || [];
      const userRestrictions = (profile?.restrictions as string[]) || [];

      let candidates = allRecipes.filter(r => r.id !== currentRecipe.id);

      // Exclude recipes contraindicated by user conditions
      if (userConditions.length > 0) {
        candidates = candidates.filter(r =>
          !r.contraindicatedConditionIds.some((cId: string) => userConditions.includes(cId))
        );
      }

      // Filter by dietary restrictions from profile
      if (userRestrictions.includes("Sin gluten")) {
        candidates = candidates.filter(r => (r.tags as any)?.glutenFree !== false);
      }
      if (userRestrictions.includes("Sin lactosa")) {
        candidates = candidates.filter(r => (r.tags as any)?.lactoseFree !== false);
      }
      if (userRestrictions.includes("Sin pescado")) {
        candidates = candidates.filter(r => !(r.tags as any)?.isFish);
      }
      if (userRestrictions.includes("Sin marisco")) {
        candidates = candidates.filter(r => !(r.tags as any)?.isSeafood);
      }

      // Score: same macroType, calorie proximity, macro proximity
      const targetCalories = currentRecipe.calories;
      const scored = candidates.map(r => {
        let score = 0;
        if (r.macroType === currentRecipe.macroType) score += 100;
        score -= Math.abs(r.calories - targetCalories) * 0.1;
        score -= Math.abs(r.protein - currentRecipe.protein) * 0.5;
        score -= Math.abs(r.carbs - currentRecipe.carbs) * 0.3;
        score -= Math.abs(r.fat - currentRecipe.fat) * 0.3;
        // Availability scoring: prefer common ingredients for user's country
        const userCountry = profile?.country || null;
        if (userCountry && userCountry !== 'GLOBAL') {
          const ings = (r as any).ingredients as any[] || [];
          for (const ing of ings) {
            if (ing.availability === 'rare') score -= 30;
            else if (ing.availability === 'medium') score -= 10;
            else if (ing.availability === 'common') score += 5;
          }
        }
        return {
          ...r,
          score,
          hasRareIngredients: ((r as any).ingredients as any[] || []).some((ing: any) => ing.availability === 'rare'),
        };
      }).sort((a, b) => b.score - a.score);

      const exclusions = getCulturalExclusions(profile);
      const results = scored.map(s => ({
        ...s,
        discardReason: recipeViolatesPrefs(s, exclusions),
      }));
      results.sort((a, b) => {
        if (a.discardReason && !b.discardReason) return 1;
        if (!a.discardReason && b.discardReason) return -1;
        return (b.score || 0) - (a.score || 0);
      });

      res.json(results.slice(0, 8));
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
          const aggKey = ing.canonicalId
            ? `cid:${ing.canonicalId}:${ing.unit.toLowerCase().trim()}`
            : `name:${ing.name.toLowerCase().trim()}:${ing.unit.toLowerCase().trim()}`;
          if (!aggregated.has(aggKey)) {
            aggregated.set(aggKey, { name: ing.name, quantity: 0, unit: ing.unit, recipes: [] });
          }
          const entry = aggregated.get(aggKey)!;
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
  // SHOPPING LIST (auto-resolve active plan)
  // ════════════════════════════════════════════
  app.get("/api/shopping-list", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const plan = await store.getActivePlanForShoppingList(req.userId!);
      if (!plan) {
        return res.status(404).json({
          message: "No tenés un plan activo. Generá o activá un plan para ver tu lista.",
          errorCode: "NO_ACTIVE_PLAN",
        });
      }

      const profile = await store.getProfileByUserId(req.userId!);
      const userCountry = profile?.country || null;

      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      if (!latestVersion) return res.json({ items: [], planId: plan.id, planName: plan.name, planCreatedAt: plan.createdAt, categories: [] });

      const meals = latestVersion.meals as any[];

      const tracking = await store.getMealTrackingForPlan(plan.id, req.userId!);
      const trackingMap = new Map(
        tracking.map(t => [`${t.day}:${t.mealType}`, t])
      );

      const totalAgg = new Map<string, {
        name: string; displayName: string; totalQty: number; consumedQty: number;
        unit: string; recipes: string[]; foodGroup: string;
      }>();

      const isDev = process.env.NODE_ENV === 'development';
      const debugLog: any[] = [];

      const daysSet = new Set<number>();
      for (const meal of meals) {
        if (meal.day) daysSet.add(meal.day);
        const recipe = recipeMap.get(meal.recipeId);
        if (!recipe) {
          if (isDev) debugLog.push({ meal: `day${meal.day}:${meal.type}`, recipeId: meal.recipeId, issue: 'recipe_not_found' });
          continue;
        }

        const ingredients = (recipe as any).ingredients as any[] | undefined;
        if (!ingredients || ingredients.length === 0) {
          const key = `generic:${recipe.id}`;
          if (!totalAgg.has(key)) {
            totalAgg.set(key, {
              name: recipe.name, displayName: recipe.name,
              totalQty: 0, consumedQty: 0, unit: "porción", recipes: [], foodGroup: "Otros",
            });
          }
          const entry = totalAgg.get(key)!;
          entry.totalQty += 1;

          const t = trackingMap.get(`${meal.day}:${meal.type}`);
          if (t?.completed) {
            const ratio = (t.gramsConsumed && meal.prescribedGrams)
              ? Math.min(2, Math.max(0, t.gramsConsumed / meal.prescribedGrams))
              : 1;
            entry.consumedQty += 1 * ratio;
          }
          if (!entry.recipes.includes(recipe.name)) entry.recipes.push(recipe.name);
          continue;
        }

        const t = trackingMap.get(`${meal.day}:${meal.type}`);
        let consumeRatio = 0;
        if (t?.completed) {
          consumeRatio = (t.gramsConsumed && meal.prescribedGrams)
            ? Math.min(2, Math.max(0, t.gramsConsumed / meal.prescribedGrams))
            : 1;
        }

        for (const ing of ingredients) {
          const aggKey = ing.canonicalId
            ? `cid:${ing.canonicalId}:${ing.unit.toLowerCase().trim()}`
            : `name:${ing.name.toLowerCase().trim()}:${ing.unit.toLowerCase().trim()}`;
          const displayName = userCountry
            ? getIngredientName(ing.name, userCountry)
            : ing.name;
          if (!totalAgg.has(aggKey)) {
            totalAgg.set(aggKey, {
              name: ing.name, displayName,
              totalQty: 0, consumedQty: 0, unit: ing.unit, recipes: [],
              foodGroup: ing.foodGroup || "Otros",
            });
          }
          const entry = totalAgg.get(aggKey)!;
          entry.totalQty += ing.quantity;
          entry.consumedQty += ing.quantity * consumeRatio;
          if (!entry.recipes.includes(recipe.name)) entry.recipes.push(recipe.name);
        }
      }

      function formatFriendly(qty: number, unit: string): { displayQty: string; displayUnit: string } {
        const u = unit.toLowerCase().trim();
        if (u === 'g' || u === 'gramos' || u === 'gr') {
          if (qty >= 1000) return { displayQty: (qty / 1000).toFixed(1).replace(/\.0$/, ''), displayUnit: 'kg' };
        }
        if (u === 'ml' || u === 'mililitros') {
          if (qty >= 1000) return { displayQty: (qty / 1000).toFixed(1).replace(/\.0$/, ''), displayUnit: 'L' };
        }
        return { displayQty: String(Math.round(qty * 10) / 10), displayUnit: unit };
      }

      const allItems = Array.from(totalAgg.entries()).map(([key, val]) => {
        const remaining = Math.max(0, val.totalQty - val.consumedQty);
        const total = formatFriendly(val.totalQty, val.unit);
        const rem = formatFriendly(remaining, val.unit);
        return {
          key,
          name: val.displayName,
          totalWeekQty: Math.round(val.totalQty * 100) / 100,
          remainingQty: Math.round(remaining * 100) / 100,
          totalDisplay: `${total.displayQty} ${total.displayUnit}`,
          remainingDisplay: `${rem.displayQty} ${rem.displayUnit}`,
          unit: val.unit,
          recipes: val.recipes,
          foodGroup: val.foodGroup,
        };
      }).sort((a, b) => a.name.localeCompare(b.name, "es"));

      const checkedItems = await store.getShoppingListChecked(plan.id, req.userId!);
      const checkedKeys = new Set(checkedItems.filter(i => i.checked).map(i => i.itemKey));

      const groupOrder = [
        "Proteínas Magras", "Carbohidratos Complejos", "Verduras Fibrosas",
        "Grasas Saludables", "Lácteos", "Frutas", "Otros",
      ];
      const grouped: Record<string, any[]> = {};
      for (const item of allItems) {
        const group = item.foodGroup || "Otros";
        if (!grouped[group]) grouped[group] = [];
        grouped[group].push({ ...item, checked: checkedKeys.has(item.key) });
      }
      const categories = groupOrder
        .filter(g => grouped[g]?.length)
        .map(g => ({ name: g, items: grouped[g] }));

      const totalConsumed = allItems.reduce((s, i) => s + (i.totalWeekQty - i.remainingQty), 0);
      const totalPrescribed = allItems.reduce((s, i) => s + i.totalWeekQty, 0);
      const percentConsumed = totalPrescribed > 0 ? Math.round((totalConsumed / totalPrescribed) * 100) : 0;

      const planAge = plan.createdAt ? (Date.now() - new Date(plan.createdAt).getTime()) / (1000 * 3600 * 24) : 0;

      res.json({
        planId: plan.id,
        planName: plan.name,
        planCreatedAt: plan.createdAt,
        planStatus: plan.status,
        daysCovered: daysSet.size,
        totalItems: allItems.length,
        categories,
        items: allItems.map(i => ({ ...i, checked: checkedKeys.has(i.key) })),
        summary: {
          percentConsumed,
          lastUpdatedAt: new Date().toISOString(),
        },
        weeklyReminderDue: planAge >= 7,
        ...(isDev ? { _debug: { mealsCount: meals.length, recipesResolved: meals.filter(m => recipeMap.has(m.recipeId)).length, ingredientsAggregated: allItems.length, issues: debugLog } } : {}),
      });
    } catch (err: any) {
      log(`Shopping list (auto) error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al generar lista de compras" });
    }
  });

  app.put("/api/shopping-list/toggle", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { itemKey, checked } = req.body;
      if (!itemKey || checked === undefined) return res.status(400).json({ message: "itemKey y checked son requeridos" });

      const plan = await store.getActivePlanForShoppingList(req.userId!);
      if (!plan) return res.status(404).json({ message: "No hay plan activo", errorCode: "NO_ACTIVE_PLAN" });

      const result = await store.toggleShoppingListItem(plan.id, req.userId!, itemKey, !!checked);
      res.json(result);
    } catch (err: any) {
      log(`Shopping list toggle error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al actualizar item" });
    }
  });

  // ════════════════════════════════════════════
  // TODAY (B2C Dashboard data)
  // ════════════════════════════════════════════
  app.get("/api/today", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
    try {
      const profile = await store.getProfileByUserId(req.userId!);
      const activePlan = await store.getActivePlanForUser(req.userId!);
      const settings = await store.getUserSettings(req.userId!);
      const today = new Date().toISOString().split("T")[0];
      const water = await store.getWaterTracking(req.userId!, today);
      const awayEventsToday = await store.getAwayEventsByUser(req.userId!, today);

      let todayMeals: any[] = [];
      let allTrackingForPlan: any[] = [];
      let planInfo: any = null;
      let recipeMap = new Map<number, any>();

      if (activePlan) {
        const plan = await store.getPlanById(activePlan.id);
        if (plan) {
          const isPendingReview = plan.status === "PENDING_REVIEW";

          if (isPendingReview) {
            planInfo = {
              id: plan.id,
              name: plan.name,
              status: plan.status,
              macroType: plan.macroType,
              submittedAt: plan.submittedAt,
              recommendations: plan.recommendations || null,
              pendingReview: true,
            };
          } else {
            const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
            if (latestVersion) {
              const dayOfWeek = new Date().getDay(); // 0=Sun, 1=Mon...
              const planDay = dayOfWeek === 0 ? 7 : dayOfWeek;

              const allRecipes = await store.getAllRecipes();
              recipeMap = new Map(allRecipes.map(r => [r.id, r]));
              const tracking = await store.getMealTrackingForPlan(plan.id, plan.userId);
              const trackingMap = new Map(tracking.map(t => [`${t.day}-${t.mealType}`, t]));
              allTrackingForPlan = tracking;

              const allMeals = latestVersion.meals as any[];
              todayMeals = allMeals
                .filter(m => m.day === planDay)
                .map(m => ({
                  ...m,
                  recipe: recipeMap.get(m.recipeId) || null,
                  tracking: trackingMap.get(`${m.day}-${m.type}`) || null,
                }));

              planInfo = {
                id: plan.id,
                name: plan.name,
                status: plan.status,
                macroType: plan.macroType,
                recommendations: plan.recommendations || null,
                totalDays: new Set(allMeals.map((m: any) => m.day)).size,
                totalMealsPerDay: todayMeals.length,
                allMeals: allMeals.map(m => ({
                  ...m,
                  recipe: recipeMap.get(m.recipeId) || null,
                  tracking: trackingMap.get(`${m.day}-${m.type}`) || null,
                })),
              };
            }
          }
        }
      }

      let dailyTargets: any = null;
      if (activePlan && activePlan.targetKcal && activePlan.targetKcal > 0) {
        dailyTargets = {
          calories: activePlan.targetKcal,
          proteinG: activePlan.targetProteinG || 0,
          carbsG: activePlan.targetCarbsG || 0,
          fatG: activePlan.targetFatG || 0,
        };
      } else if (profile) {
        const tInputs = profileToTargetInputs(profile);
        if (tInputs) {
          const t = calculateTargets(tInputs);
          dailyTargets = { calories: t.targetKcal, proteinG: t.proteinG, carbsG: t.carbsG, fatG: t.fatG };
        }
      }

      const { scaleNutrition, computeDelta } = await import("@shared/schema");
      let consumedCalories = 0, consumedProtein = 0, consumedCarbs = 0, consumedFat = 0;
      let prescribedCalories = 0, prescribedProtein = 0, prescribedCarbs = 0, prescribedFat = 0;
      for (const m of todayMeals) {
        const hasPrescribedMacros = m.prescribedKcal != null;
        const mealPKcal = hasPrescribedMacros ? m.prescribedKcal : (m.recipe ? scaleNutrition(m.recipe, m.prescribedGrams || m.recipe.servingGrams || 100).calories : 0);
        const mealPProtein = hasPrescribedMacros ? m.prescribedProteinG : (m.recipe ? scaleNutrition(m.recipe, m.prescribedGrams || m.recipe.servingGrams || 100).protein : 0);
        const mealPCarbs = hasPrescribedMacros ? m.prescribedCarbsG : (m.recipe ? scaleNutrition(m.recipe, m.prescribedGrams || m.recipe.servingGrams || 100).carbs : 0);
        const mealPFat = hasPrescribedMacros ? m.prescribedFatG : (m.recipe ? scaleNutrition(m.recipe, m.prescribedGrams || m.recipe.servingGrams || 100).fat : 0);

        prescribedCalories += mealPKcal;
        prescribedProtein += mealPProtein;
        prescribedCarbs += mealPCarbs;
        prescribedFat += mealPFat;

        if (m.tracking?.completed) {
          const baseGrams = m.prescribedGrams || (m.recipe?.servingGrams) || 100;
          let ratio = 1;
          if (m.tracking.gramsConsumed && baseGrams > 0) {
            ratio = Math.min(2, Math.max(0, m.tracking.gramsConsumed / baseGrams));
          }
          consumedCalories += Math.round(mealPKcal * ratio);
          consumedProtein += Math.round(mealPProtein * ratio);
          consumedCarbs += Math.round(mealPCarbs * ratio);
          consumedFat += Math.round(mealPFat * ratio);
        }

        if (m.recipe) {
          const pg = m.prescribedGrams || m.recipe.servingGrams || 100;
          m.scaledNutrition = scaleNutrition(m.recipe, pg);
        }
        if (m.tracking?.gramsConsumed) {
          const baseG = m.prescribedGrams || (m.recipe?.servingGrams) || 100;
          m.delta = computeDelta(baseG, m.tracking.gramsConsumed);
        }
      }

      // Compliance scoring
      let compliance: any = null;
      if (activePlan) {
        const totalCompleted = allTrackingForPlan.filter(t => t.completed).length;
        const latestVersion = (await store.getPlanById(activePlan.id))?.versions.sort((a, b) => b.version - a.version)[0];
        const totalMeals = latestVersion ? (latestVersion.meals as any[]).length : 1;
        const completionPct = Math.round((totalCompleted / totalMeals) * 100);

        // Streak: consecutive days with all meals completed
        const mealsByDay = new Map<number, any[]>();
        if (latestVersion) {
          for (const m of latestVersion.meals as any[]) {
            if (!mealsByDay.has(m.day)) mealsByDay.set(m.day, []);
            mealsByDay.get(m.day)!.push(m);
          }
        }
        const trackingByDay = new Map<number, number>();
        for (const t of allTrackingForPlan) {
          if (t.completed) {
            trackingByDay.set(t.day, (trackingByDay.get(t.day) || 0) + 1);
          }
        }

        let streak = 0;
        const dayOfWeek = new Date().getDay();
        const currentPlanDay = dayOfWeek === 0 ? 7 : dayOfWeek;
        for (let d = currentPlanDay; d >= 1; d--) {
          const dayMeals = mealsByDay.get(d);
          if (!dayMeals) break;
          const completedCount = trackingByDay.get(d) || 0;
          if (completedCount >= dayMeals.length) {
            streak++;
          } else {
            if (d < currentPlanDay) break;
          }
        }

        const kcalDeviation = dailyTargets?.calories ? consumedCalories - dailyTargets.calories : 0;

        let weeklyAdherence: any = null;
        if (latestVersion && dailyTargets) {
          const allMealsArr = latestVersion.meals as any[];
          let totalPrescribedKcal = 0, totalConsumedKcal = 0;
          let totalPrescribedProtein = 0, totalConsumedProtein = 0;
          for (let d = 1; d <= currentPlanDay; d++) {
            const dayMeals = allMealsArr.filter((m: any) => m.day === d);
            for (const dm of dayMeals) {
              const recipeRef = recipeMap.get(dm.recipeId);
              const hasPM = dm.prescribedKcal != null;
              const pKcal = hasPM ? dm.prescribedKcal : (recipeRef ? scaleNutrition(recipeRef, dm.prescribedGrams || recipeRef.servingGrams || 100).calories : 0);
              const pProt = hasPM ? dm.prescribedProteinG : (recipeRef ? scaleNutrition(recipeRef, dm.prescribedGrams || recipeRef.servingGrams || 100).protein : 0);
              totalPrescribedKcal += pKcal;
              totalPrescribedProtein += pProt;

              const tk = allTrackingForPlan.find(t => t.day === d && t.mealType === dm.type);
              if (tk?.completed) {
                const baseG = dm.prescribedGrams || (recipeRef?.servingGrams) || 100;
                let ratio = 1;
                if (tk.gramsConsumed && baseG > 0) {
                  ratio = Math.min(2, Math.max(0, tk.gramsConsumed / baseG));
                }
                totalConsumedKcal += Math.round(pKcal * ratio);
                totalConsumedProtein += Math.round(pProt * ratio);
              }
            }
          }
          weeklyAdherence = {
            kcalAdherencePct: totalPrescribedKcal > 0 ? Math.round((totalConsumedKcal / totalPrescribedKcal) * 100) : 0,
            proteinAdherencePct: totalPrescribedProtein > 0 ? Math.round((totalConsumedProtein / totalPrescribedProtein) * 100) : 0,
            totalPrescribedKcal,
            totalConsumedKcal,
            totalPrescribedProtein,
            totalConsumedProtein,
          };
        }

        compliance = {
          completionPct,
          totalCompleted,
          totalMeals,
          streak,
          kcalDeviation,
          todayCompletedCount: todayMeals.filter(m => m.tracking?.completed).length,
          todayTotalCount: todayMeals.length,
          todayPct: todayMeals.length > 0 ? Math.round((todayMeals.filter(m => m.tracking?.completed).length / todayMeals.length) * 100) : 0,
          weeklyAdherence,
        };
      }

      const gamification = {
        totalXp: settings?.totalXp || 0,
        level: settings?.level || 1,
        currentStreak: settings?.currentStreak || 0,
        bestStreak: settings?.bestStreak || 0,
      };
      const { getLevelForXp } = await import("@shared/schema");
      const levelInfo = getLevelForXp(gamification.totalXp);
      const activeChallenges = await store.getAssignmentsForUser(req.userId!);
      const activeOnly = activeChallenges.filter(a => a.status === "active");

      const planAgeInDays = activePlan?.createdAt
        ? (Date.now() - new Date(activePlan.createdAt).getTime()) / (1000 * 3600 * 24) : 0;

      res.json({
        profile: profile || null,
        plan: planInfo,
        todayMeals,
        dailyTargets,
        consumed: { calories: consumedCalories, protein: consumedProtein, carbs: consumedCarbs, fat: consumedFat },
        prescribed: { calories: prescribedCalories, protein: prescribedProtein, carbs: prescribedCarbs, fat: prescribedFat },
        water: { glasses: water?.glasses || 0, goal: settings?.waterGoalGlasses || 8 },
        settings: settings || null,
        compliance,
        awayEvents: awayEventsToday,
        gamification: { ...gamification, ...levelInfo },
        activeChallenges: activeOnly,
        weeklyReminderDue: planAgeInDays >= 7,
      });
    } catch (err: any) {
      log(`Today error: ${err.message}`, "today");
      res.status(500).json({ message: "Error al cargar datos de hoy" });
    }
  });

  // ════════════════════════════════════════════
  // INSIGHTS / SCORING
  // ════════════════════════════════════════════
  app.get("/api/insights", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const profile = await store.getProfileByUserId(req.userId!);
      const activePlan = await store.getActivePlanForUser(req.userId!);

      if (!activePlan) {
        return res.json({ hasPlan: false, weekly: null, streak: 0 });
      }

      const plan = await store.getPlanById(activePlan.id);
      if (!plan) return res.json({ hasPlan: false, weekly: null, streak: 0 });

      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      if (!latestVersion) return res.json({ hasPlan: false, weekly: null, streak: 0 });

      const allMeals = latestVersion.meals as any[];
      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const tracking = await store.getMealTrackingForPlan(plan.id, plan.userId);
      const trackingMap = new Map(tracking.map(t => [`${t.day}-${t.mealType}`, t]));

      let dailyCalorieTarget = 0;
      let macroTargets: { proteinG: number; carbsG: number; fatG: number } | null = null;
      if (activePlan && activePlan.targetKcal && activePlan.targetKcal > 0) {
        dailyCalorieTarget = activePlan.targetKcal;
        macroTargets = {
          proteinG: activePlan.targetProteinG || 0,
          carbsG: activePlan.targetCarbsG || 0,
          fatG: activePlan.targetFatG || 0,
        };
      } else if (profile) {
        const tInputs = profileToTargetInputs(profile);
        if (tInputs) {
          const t = calculateTargets(tInputs);
          dailyCalorieTarget = t.targetKcal;
          macroTargets = { proteinG: t.proteinG, carbsG: t.carbsG, fatG: t.fatG };
        }
      }

      const dailyData = [];
      const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

      for (let day = 1; day <= 7; day++) {
        const dayMeals = allMeals.filter(m => m.day === day);
        const completedMeals = dayMeals.filter(m => trackingMap.get(`${m.day}-${m.type}`)?.completed);
        const completionPct = dayMeals.length > 0 ? Math.round((completedMeals.length / dayMeals.length) * 100) : 0;

        let consumedCal = 0, consumedP = 0, consumedC = 0, consumedF = 0;
        let plannedCal = 0;
        const { scaleNutrition: scaleNut } = await import("@shared/schema");
        for (const m of dayMeals) {
          const recipe = recipeMap.get(m.recipeId);
          const hasPM = m.prescribedKcal != null;
          const mealPKcal = hasPM ? m.prescribedKcal : (recipe ? scaleNut(recipe, m.prescribedGrams || recipe.servingGrams || 100).calories : 0);
          const mealPProt = hasPM ? m.prescribedProteinG : (recipe ? scaleNut(recipe, m.prescribedGrams || recipe.servingGrams || 100).protein : 0);
          const mealPCarbs = hasPM ? m.prescribedCarbsG : (recipe ? scaleNut(recipe, m.prescribedGrams || recipe.servingGrams || 100).carbs : 0);
          const mealPFat = hasPM ? m.prescribedFatG : (recipe ? scaleNut(recipe, m.prescribedGrams || recipe.servingGrams || 100).fat : 0);
          plannedCal += mealPKcal;

          const trk = trackingMap.get(`${m.day}-${m.type}`);
          if (trk?.completed) {
            const baseG = m.prescribedGrams || (recipe?.servingGrams) || 100;
            let ratio = 1;
            if (trk.gramsConsumed && baseG > 0) {
              ratio = Math.min(2, Math.max(0, trk.gramsConsumed / baseG));
            }
            consumedCal += Math.round(mealPKcal * ratio);
            consumedP += Math.round(mealPProt * ratio);
            consumedC += Math.round(mealPCarbs * ratio);
            consumedF += Math.round(mealPFat * ratio);
          }
        }

        dailyData.push({
          day,
          dayName: dayNames[day - 1],
          completionPct,
          completedMeals: completedMeals.length,
          totalMeals: dayMeals.length,
          consumedCalories: consumedCal,
          plannedCalories: plannedCal,
          targetCalories: dailyCalorieTarget,
          kcalDeviation: dailyCalorieTarget > 0 ? consumedCal - dailyCalorieTarget : 0,
          consumedProtein: consumedP,
          consumedCarbs: consumedC,
          consumedFat: consumedF,
        });
      }

      // Overall compliance
      const totalMeals = allMeals.length;
      const totalCompleted = tracking.filter(t => t.completed).length;
      const weeklyCompletionPct = totalMeals > 0 ? Math.round((totalCompleted / totalMeals) * 100) : 0;

      // Streak
      const dayOfWeek = new Date().getDay();
      const currentPlanDay = dayOfWeek === 0 ? 7 : dayOfWeek;
      let streak = 0;
      for (let d = currentPlanDay; d >= 1; d--) {
        const dayMeals = allMeals.filter(m => m.day === d);
        if (dayMeals.length === 0) break;
        const completedCount = dayMeals.filter(m => trackingMap.get(`${m.day}-${m.type}`)?.completed).length;
        if (completedCount >= dayMeals.length) {
          streak++;
        } else {
          if (d < currentPlanDay) break;
        }
      }

      const dayOfWeekIns = new Date().getDay();
      const currentPlanDayIns = dayOfWeekIns === 0 ? 7 : dayOfWeekIns;
      const elapsedDays = dailyData.filter(d => d.day <= currentPlanDayIns && (d.completedMeals > 0 || d.day < currentPlanDayIns));
      const elapsedCount = Math.max(1, elapsedDays.length);
      const avgKcalDeviation = dailyCalorieTarget > 0
        ? Math.round(elapsedDays.reduce((s, d) => s + d.kcalDeviation, 0) / elapsedCount)
        : 0;

      res.json({
        hasPlan: true,
        planName: plan.name,
        weekly: {
          completionPct: weeklyCompletionPct,
          totalCompleted,
          totalMeals,
          dailyData,
          avgKcalDeviation,
          targetCalories: dailyCalorieTarget,
          macroTargets,
        },
        streak,
      });
    } catch (err: any) {
      log(`Insights error: ${err.message}`, "insights");
      res.status(500).json({ message: "Error al cargar insights" });
    }
  });

  // ════════════════════════════════════════════
  // USER SETTINGS
  // ════════════════════════════════════════════
  app.get("/api/settings", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const settings = await store.getUserSettings(req.userId!);
      res.json(settings || { mealSchedule: [], waterGoalGlasses: 8, enableReminders: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener configuración" });
    }
  });

  app.put("/api/settings", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { mealSchedule, waterGoalGlasses, enableReminders } = req.body;
      const settings = await store.upsertUserSettings(req.userId!, {
        mealSchedule, waterGoalGlasses, enableReminders,
      });
      res.json(settings);
    } catch (err: any) {
      res.status(500).json({ message: "Error al guardar configuración" });
    }
  });

  // ════════════════════════════════════════════
  // WATER TRACKING
  // ════════════════════════════════════════════
  app.get("/api/water", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const date = (req.query.date as string) || new Date().toISOString().split("T")[0];
      const water = await store.getWaterTracking(req.userId!, date);
      res.json({ glasses: water?.glasses || 0 });
    } catch (err: any) {
      res.status(500).json({ message: "Error" });
    }
  });

  app.put("/api/water", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { glasses, date } = req.body;
      const d = date || new Date().toISOString().split("T")[0];
      const result = await store.upsertWaterTracking(req.userId!, d, glasses ?? 0);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar agua" });
    }
  });

  // ════════════════════════════════════════════
  // AWAY FROM HOME EVENTS
  // ════════════════════════════════════════════
  app.post("/api/away-events", authMiddleware, async (req: AuthRequest, res) => {
    if (await checkVerification(req, res)) return;
    try {
      const { planId, date, day, mealType, context, chosenOption, notes } = req.body;
      if (!context) return res.status(400).json({ message: "Contexto es requerido" });
      const event = await store.createAwayEvent({
        userId: req.userId!,
        planId, date: date || new Date().toISOString().split("T")[0],
        day, mealType, context, chosenOption, notes,
      });
      res.status(201).json(event);
    } catch (err: any) {
      res.status(500).json({ message: "Error al guardar evento" });
    }
  });

  app.get("/api/away-events", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const date = req.query.date as string | undefined;
      const events = await store.getAwayEventsByUser(req.userId!, date);
      res.json(events);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener eventos" });
    }
  });

  app.get("/api/away-options", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { AWAY_OPTIONS_BY_COUNTRY } = await import("@shared/schema");
      const profile = await store.getProfileByUserId(req.userId!);
      const country = profile?.country || 'GLOBAL';

      const options = [
        ...(AWAY_OPTIONS_BY_COUNTRY[country] || []),
        ...(country !== 'GLOBAL' ? (AWAY_OPTIONS_BY_COUNTRY['GLOBAL'] || []) : []),
      ];

      const restrictions = (profile?.restrictions as string[]) || [];
      let filtered = options;

      if (restrictions.includes('Sin gluten')) {
        filtered = filtered.filter(o => o.tags?.includes('glutenFree'));
      }
      if (restrictions.includes('Sin lactosa')) {
        filtered = filtered.filter(o => o.tags?.includes('lactoseFree'));
      }
      if (restrictions.includes('Sin pescado')) {
        filtered = filtered.filter(o => !o.tags?.includes('isFish'));
      }
      if (restrictions.includes('Sin marisco')) {
        filtered = filtered.filter(o => !o.tags?.includes('isSeafood'));
      }

      if (profile?.noPork) {
        filtered = filtered.filter(o => !o.tags?.includes('pork'));
      }
      if (profile?.noRedMeat) {
        filtered = filtered.filter(o => !o.tags?.includes('redMeat'));
      }
      if (profile?.spicy === false) {
        filtered = filtered.filter(o => !o.tags?.includes('spicy'));
      }
      if (profile?.kosherRequired) {
        filtered = filtered.filter(o => o.tags?.includes('isKosher'));
      }

      const seen = new Set<string>();
      const unique = filtered.filter(o => {
        if (seen.has(o.name)) return false;
        seen.add(o.name);
        return true;
      });

      res.json({ options: unique, country });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener opciones" });
    }
  });

  // ════════════════════════════════════════════
  // GAMIFICATION (B2C)
  // ════════════════════════════════════════════
  app.get("/api/gamification", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const settings = await store.getUserSettings(req.userId!);
      const { getLevelForXp } = await import("@shared/schema");
      const levelInfo = getLevelForXp(settings?.totalXp || 0);
      const userAch = await store.getUserAchievementsList(req.userId!);
      const allAch = await store.getAllAchievements();
      const activeChallenges = await store.getAssignmentsForUser(req.userId!);
      res.json({
        xp: settings?.totalXp || 0,
        level: levelInfo.level,
        progress: levelInfo.progress,
        nextThreshold: levelInfo.nextThreshold,
        currentStreak: settings?.currentStreak || 0,
        bestStreak: settings?.bestStreak || 0,
        unlockedAchievements: userAch,
        allAchievements: allAch,
        challenges: activeChallenges,
      });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener gamificación" });
    }
  });

  app.post("/api/gamification/xp", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { action, amount } = req.body;
      const { XP_ACTIONS, getLevelForXp } = await import("@shared/schema");
      const xpAmount = amount || XP_ACTIONS[action]?.xp || 0;
      if (xpAmount <= 0) return res.status(400).json({ message: "Acción inválida" });

      const oldSettings = await store.getUserSettings(req.userId!);
      const oldLevel = oldSettings?.level || 1;
      const updated = await store.addXp(req.userId!, xpAmount);
      const newLevelInfo = getLevelForXp(updated.totalXp || 0);
      const leveledUp = newLevelInfo.level > oldLevel;

      res.json({
        xpGained: xpAmount,
        totalXp: updated.totalXp,
        level: newLevelInfo.level,
        progress: newLevelInfo.progress,
        nextThreshold: newLevelInfo.nextThreshold,
        leveledUp,
        action,
      });
    } catch (err: any) {
      res.status(500).json({ message: "Error al agregar XP" });
    }
  });

  app.post("/api/gamification/evaluate", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const userId = req.userId!;
      const results = await evaluateUserChallenges(userId);
      const achievementResults = await checkAndGrantAchievements(userId);
      res.json({ challengeResults: results, achievements: achievementResults });
    } catch (err: any) {
      log(`Eval error: ${err.message}`, "gamification");
      res.status(500).json({ message: "Error en evaluación" });
    }
  });

  // ════════════════════════════════════════════
  // B2B PANEL
  // ════════════════════════════════════════════
  app.get("/api/b2b/clients", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const ownClients = await store.getUsersByCoach(req.userId!);
      const orphanedClients = await store.getOrphanedB2CClients();
      const allClients = [...ownClients];
      const ownIds = new Set(ownClients.map(c => c.id));
      for (const oc of orphanedClients) {
        if (!ownIds.has(oc.id)) allClients.push(oc);
      }
      const result = await Promise.all(allClients.map(async (c) => {
        const profile = await store.getProfileByUserId(c.id);
        const clientPlans = await store.getPlansByUser(c.id);
        const isOrphaned = !c.coachId || !(await store.isValidCoach(c.coachId));
        const isMine = c.coachId === req.userId;
        return {
          id: c.id, email: c.email, name: c.name, role: c.role,
          profileComplete: !!profile?.age,
          planCount: clientPlans.length,
          latestPlanStatus: clientPlans.length > 0 ? clientPlans[clientPlans.length - 1].status : null,
          staffVerified: c.staffVerified,
          coachId: c.coachId,
          isOrphaned,
          isMine,
          disabled: c.disabled || false,
          disabledReason: c.disabledReason || null,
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

      const token = crypto.randomBytes(24).toString("hex");
      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const invitation = await store.createInvitation({
        token,
        nutritionistId: req.userId!,
        clientEmail: email,
        clientName: name || undefined,
        expiresAt,
      });

      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['host'] || 'localhost:5000';
      const inviteLink = `${protocol}://${host}/auth?invite=${token}`;

      const nutritionist = await store.getUserById(req.userId!);
      const { buildInviteEmail, sendEmail } = await import('./email');
      const emailContent = buildInviteEmail({
        clientName: name || undefined,
        nutritionistName: nutritionist?.name || 'Tu nutricionista',
        inviteLink,
      });
      const emailResult = await sendEmail({ to: email, ...emailContent });

      await store.updateInvitationSent(invitation.id);

      res.status(201).json({
        invitation,
        inviteLink,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
        emailProvider: emailResult.provider,
        fallbackHtml: emailResult.fallbackHtml,
        copyText: `¡Hola${name ? ` ${name}` : ''}! Te invito a usar Wizfood para gestionar tu nutrición. Registrate aquí: ${inviteLink}`,
      });
    } catch (err: any) {
      log(`Create client error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear cliente" });
    }
  });

  app.post("/api/b2b/clients/batch", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { clients: rows } = req.body;
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ message: "No se recibieron clientes" });
      }
      if (rows.length > 200) {
        return res.status(400).json({ message: "Máximo 200 clientes por lote" });
      }

      const nutritionist = await store.getUserById(req.userId!);
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['host'] || 'localhost:5000';

      let emailModule: any = null;
      try {
        emailModule = await import('./email');
      } catch {}

      const results: { email: string; name: string; status: 'created' | 'duplicate' | 'error'; inviteLink?: string; emailSent?: boolean; error?: string }[] = [];

      for (const row of rows) {
        const email = (row.email || '').trim().toLowerCase();
        const nombre = (row.nombre || '').trim();
        const apellido = (row.apellido || '').trim();
        const fullName = [nombre, apellido].filter(Boolean).join(' ');

        if (!email || !nombre) {
          results.push({ email: email || '(vacío)', name: fullName || '(vacío)', status: 'error', error: 'Email y nombre son requeridos' });
          continue;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          results.push({ email, name: fullName, status: 'error', error: 'Email inválido' });
          continue;
        }

        try {
          const existing = await store.getUserByEmail(email);
          if (existing) {
            results.push({ email, name: fullName, status: 'duplicate' });
            continue;
          }

          const token = crypto.randomBytes(24).toString("hex");
          const expiresAt = new Date(Date.now() + 14 * 24 * 3600 * 1000);
          await store.createInvitation({
            token,
            nutritionistId: req.userId!,
            clientEmail: email,
            clientName: fullName || undefined,
            expiresAt,
          });

          const inviteLink = `${protocol}://${host}/auth?invite=${token}`;

          let emailSent = false;
          if (emailModule) {
            try {
              const emailContent = emailModule.buildInviteEmail({
                clientName: fullName || undefined,
                nutritionistName: nutritionist?.name || 'Tu nutricionista',
                inviteLink,
              });
              const result = await emailModule.sendEmail({ to: email, ...emailContent });
              emailSent = result.sent;
            } catch {}
          }

          results.push({ email, name: fullName, status: 'created', inviteLink, emailSent });
        } catch (err: any) {
          results.push({ email, name: fullName, status: 'error', error: err.message });
        }
      }

      const summary = {
        total: results.length,
        created: results.filter(r => r.status === 'created').length,
        duplicates: results.filter(r => r.status === 'duplicate').length,
        errors: results.filter(r => r.status === 'error').length,
        emailsSent: results.filter(r => r.emailSent).length,
      };

      log(`Batch import: ${summary.created} created, ${summary.duplicates} duplicates, ${summary.errors} errors for nutritionist ${req.userId}`, "b2b");

      res.json({ results, summary });
    } catch (err: any) {
      log(`Batch import error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al importar clientes" });
    }
  });

  // ════════════════════════════════════════════
  // INVITATIONS (B2B)
  // ════════════════════════════════════════════
  app.post("/api/b2b/invitations", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { clientEmail, clientName, country, expiresInDays } = req.body;
      const token = crypto.randomBytes(24).toString("hex");
      const expiresAt = expiresInDays ? new Date(Date.now() + expiresInDays * 24 * 3600 * 1000) : undefined;
      const invitation = await store.createInvitation({
        token,
        nutritionistId: req.userId!,
        country: country || undefined,
        clientEmail: clientEmail || undefined,
        clientName: clientName || undefined,
        expiresAt,
      });
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['host'] || 'localhost:5000';
      const inviteLink = `${protocol}://${host}/auth?invite=${token}`;

      let emailSent = false;
      let emailError: string | undefined;
      let fallbackHtml: string | undefined;
      if (clientEmail) {
        const nutritionist = await store.getUserById(req.userId!);
        const { buildInviteEmail, sendEmail } = await import('./email');
        const emailContent = buildInviteEmail({
          clientName: clientName || undefined,
          nutritionistName: nutritionist?.name || 'Tu nutricionista',
          inviteLink,
        });
        const result = await sendEmail({ to: clientEmail, ...emailContent });
        emailSent = result.sent;
        emailError = result.error;
        fallbackHtml = result.fallbackHtml;
        await store.updateInvitationSent(invitation.id);
      }

      res.status(201).json({ invitation, inviteLink, emailSent, emailError, fallbackHtml });
    } catch (err: any) {
      log(`Create invitation error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear invitación" });
    }
  });

  app.get("/api/b2b/invitations", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const list = await store.getInvitationsByNutritionist(req.userId!);
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['host'] || 'localhost:5000';
      const result = list.map(inv => ({
        ...inv,
        inviteLink: `${protocol}://${host}/auth?invite=${inv.token}`,
        isExpired: inv.expiresAt ? new Date(inv.expiresAt) < new Date() : false,
        isUsed: !!inv.usedAt,
      }));
      res.json(result);
    } catch (err: any) {
      log(`List invitations error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al listar invitaciones" });
    }
  });

  app.post("/api/b2b/invitations/:id/resend", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const updated = await store.updateInvitationSent(req.params.id);
      if (!updated) return res.status(404).json({ message: "Invitación no encontrada" });
      if (updated.expiresAt && new Date(updated.expiresAt) < new Date()) {
        return res.status(410).json({ message: "Invitación expirada. Creá una nueva." });
      }
      const protocol = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['host'] || 'localhost:5000';
      const inviteLink = `${protocol}://${host}/auth?invite=${updated.token}`;

      let emailSent = false;
      let emailError: string | undefined;
      let fallbackHtml: string | undefined;
      if (updated.clientEmail) {
        const nutritionist = await store.getUserById(req.userId!);
        const { buildInviteEmail, sendEmail } = await import('./email');
        const emailContent = buildInviteEmail({
          clientName: updated.clientName || undefined,
          nutritionistName: nutritionist?.name || 'Tu nutricionista',
          inviteLink,
        });
        const result = await sendEmail({ to: updated.clientEmail, ...emailContent });
        emailSent = result.sent;
        emailError = result.error;
        fallbackHtml = result.fallbackHtml;
      }

      res.json({
        invitation: updated,
        inviteLink,
        emailSent,
        emailError,
        fallbackHtml,
        copyText: `¡Hola${updated.clientName ? ` ${updated.clientName}` : ''}! Te invito a usar Wizfood para gestionar tu nutrición. Registrate aquí: ${inviteLink}`,
      });
    } catch (err: any) {
      log(`Resend invitation error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al reenviar invitación" });
    }
  });

  app.get("/api/invitations/validate/:token", async (req, res) => {
    try {
      const invitation = await store.getInvitationByToken(req.params.token);
      if (!invitation) return res.json({ valid: false, reason: "not_found" });
      if (invitation.usedAt) return res.json({ valid: false, reason: "already_used" });
      if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) return res.json({ valid: false, reason: "expired" });
      const nutritionist = await store.getUserById(invitation.nutritionistId);
      res.json({
        valid: true,
        nutritionistName: nutritionist?.name || "Nutricionista",
        nutritionistLogoUrl: nutritionist?.logoUrl || undefined,
        clientName: invitation.clientName || undefined,
        clientEmail: invitation.clientEmail || undefined,
        country: invitation.country || undefined,
      });
    } catch (err: any) {
      res.status(500).json({ valid: false, reason: "error" });
    }
  });

  app.put("/api/b2b/clients/:clientId", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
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
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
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
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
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
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const checkIns = await store.getCheckInsByUser(clientId);
      res.json(checkIns);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins del cliente" });
    }
  });

  // B2B: get client weekly checkins
  app.get("/api/b2b/clients/:clientId/weekly-checkins", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const checkins = await store.getRecentWeeklyCheckins(clientId, 12);
      res.json(checkins);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener check-ins semanales" });
    }
  });

  // B2B: get client targets summary (current kcal, macros, tolerances, adherence)
  app.get("/api/b2b/clients/:clientId/targets", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const profile = await store.getProfileByUserId(clientId);
      if (!profile) return res.json({ targets: null });

      let computedTargets: any = null;
      const canCompute = profile.sex && profile.age && profile.height && profile.weight;
      if (canCompute) {
        try {
          const { calculateTargets, profileToTargetInputs } = await import("./tdee-engine");
          const inputs = profileToTargetInputs(profile as any);
          computedTargets = calculateTargets(inputs);
        } catch {}
      }

      const storedTargets = {
        targetKcal: profile.lastTargetKcal ?? computedTargets?.targetKcal ?? 0,
        proteinG: profile.lastMacros ? (profile.lastMacros as any).proteinG : (computedTargets?.proteinG ?? 0),
        carbsG: profile.lastMacros ? (profile.lastMacros as any).carbsG : (computedTargets?.carbsG ?? 0),
        fatG: profile.lastMacros ? (profile.lastMacros as any).fatG : (computedTargets?.fatG ?? 0),
        bmr: profile.computedBmr ?? computedTargets?.bmr ?? 0,
        tdee: profile.computedTdee ?? computedTargets?.tdee ?? 0,
      };

      const activePlan = (await store.getPlansByUser(clientId)).find(p => p.status === 'APPROVED' || p.status === 'DRAFT');
      const adjustments = activePlan ? await store.getPlanAdjustments(activePlan.id) : [];

      res.json({
        targets: storedTargets,
        tolerances: computedTargets?.tolerances ?? null,
        activePlanId: activePlan?.id ?? null,
        adjustments,
      });
    } catch (err: any) {
      log(`B2B targets error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener targets" });
    }
  });

  // B2B: adjust client target (with audit)
  app.post("/api/b2b/clients/:clientId/adjust-target", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const { targetKcal, proteinG, carbsG, fatG, reason } = req.body;
      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        return res.status(400).json({ message: "Motivo obligatorio" });
      }
      if (!targetKcal || Number(targetKcal) <= 0) {
        return res.status(400).json({ message: "targetKcal inválido" });
      }

      const profile = await store.getProfileByUserId(clientId);
      const oldKcal = profile?.lastTargetKcal ?? 0;
      const newKcal = Number(targetKcal);
      const deltaKcal = newKcal - oldKcal;

      const newMacros = {
        proteinG: Number(proteinG) || 0,
        carbsG: Number(carbsG) || 0,
        fatG: Number(fatG) || 0,
      };

      await store.updateProfileTargets(clientId, {
        lastTargetKcal: newKcal,
        lastMacros: newMacros,
      });

      const activePlan = (await store.getPlansByUser(clientId)).find(p => p.status === 'APPROVED' || p.status === 'DRAFT');
      let adjustment = null;
      if (activePlan) {
        adjustment = await store.createPlanAdjustment({
          planId: activePlan.id,
          userId: clientId,
          deltaKcal,
          newTargetKcal: newKcal,
          reason: reason.trim(),
          appliedBy: `B2B:${req.userId}`,
        });
      }

      log(`B2B adjusted targets for client ${clientId} by coach ${req.userId}: ${oldKcal}→${newKcal} kcal, reason: ${reason}`, "b2b");

      res.json({
        success: true,
        adjustment,
        newTargets: { targetKcal: newKcal, ...newMacros },
      });
    } catch (err: any) {
      log(`B2B adjust-target error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al ajustar target" });
    }
  });

  // B2B: simplify plan (reduce variety - repeat top recipes across days)
  app.post("/api/b2b/clients/:clientId/simplify-plan", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }

      const activePlan = (await store.getPlansByUser(clientId)).find(p => p.status === 'APPROVED' || p.status === 'DRAFT');
      if (!activePlan) {
        return res.status(404).json({ message: "No hay plan activo para simplificar" });
      }

      const latestVersion = await store.getLatestPlanVersion(activePlan.id);
      if (!latestVersion) {
        return res.status(404).json({ message: "Plan sin versiones" });
      }

      const meals = latestVersion.meals as any[];
      const mealTypes = [...new Set(meals.map(m => m.type))];

      const simplifiedMeals = meals.map(m => {
        const sameTypeMeals = meals.filter(x => x.type === m.type);
        const firstOfType = sameTypeMeals[0];
        return {
          ...m,
          recipeId: firstOfType.recipeId,
          prescribedGrams: firstOfType.prescribedGrams,
          prescribedKcal: firstOfType.prescribedKcal,
          prescribedProteinG: firstOfType.prescribedProteinG,
          prescribedCarbsG: firstOfType.prescribedCarbsG,
          prescribedFatG: firstOfType.prescribedFatG,
        };
      });

      await store.createPlanVersion(activePlan.id, simplifiedMeals);

      await store.createPlanAdjustment({
        planId: activePlan.id,
        userId: clientId,
        deltaKcal: 0,
        reason: "Plan simplificado: misma receta por comida para mayor adherencia",
        appliedBy: `B2B:${req.userId}`,
      });

      log(`B2B simplified plan ${activePlan.id} for client ${clientId}`, "b2b");
      res.json({ success: true, message: "Plan simplificado exitosamente" });
    } catch (err: any) {
      log(`B2B simplify-plan error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al simplificar plan" });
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
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }

      const clientProfile = await store.getProfileByUserId(clientId);
      if (!clientProfile) {
        return res.status(400).json({ message: "Perfil incompleto", errorCode: "PROFILE_INCOMPLETE", missingFields: ["País", "Sexo", "Edad", "Estatura", "Peso", "Objetivo", "Nivel de actividad", "Comidas por día"] });
      }

      const missingFields = getProfileMissingFields(clientProfile);
      if (missingFields.length > 0) {
        return res.status(400).json({ message: "Perfil incompleto", errorCode: "PROFILE_INCOMPLETE", missingFields });
      }

      const result = await generatePlanForProfile(clientProfile, clientId, ` (${client.name})`, warnings, req.userId);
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

  app.patch("/api/b2b/plans/:id/recommendations", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { recommendations } = req.body;
      if (typeof recommendations !== "string") {
        return res.status(400).json({ message: "recommendations debe ser un string" });
      }
      const plan = await store.getPlanById(req.params.id as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      const updated = await store.updatePlanRecommendations(req.params.id as string, recommendations);
      res.json(updated);
    } catch (err: any) {
      log(`B2B update plan recommendations error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al actualizar recomendaciones" });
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

  // ════════════════════════════════════════════
  // B2B PLAN FROM TEXT
  // ════════════════════════════════════════════
  app.post("/api/b2b/clients/:clientId/plans/from-text", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) return res.status(404).json({ message: "Cliente no encontrado" });

      const { text, country, resolvedMeals, action } = req.body;
      if (!text && !resolvedMeals) return res.status(400).json({ message: "Texto del plan es requerido" });

      const clientProfile = await store.getProfileByUserId(clientId);
      const planCountry = country || clientProfile?.country || null;
      if (!planCountry) return res.status(400).json({ message: "País del cliente es requerido", errorCode: "COUNTRY_REQUIRED" });

      const recipesPool = await store.getRecipesForNutritionist(req.userId!);
      const recipesByCountry = recipesPool.filter(r => {
        if (!r.country || r.country === "GLOBAL") return true;
        return r.country === planCountry;
      });

      if (resolvedMeals && Array.isArray(resolvedMeals)) {
        const meals: any[] = [];
        for (const rm of resolvedMeals) {
          if (!rm.recipeId) continue;
          const recipe = recipesByCountry.find(r => r.id === rm.recipeId) || recipesPool.find(r => r.id === rm.recipeId);
          if (!recipe) continue;
          const servBase = recipe.servingGrams || 100;
          const prescribedGrams = rm.prescribedGrams || servBase;
          meals.push({
            day: rm.day,
            type: rm.type,
            recipeId: rm.recipeId,
            prescribedGrams,
            status: "PENDING",
          });
        }

        if (meals.length === 0) return res.status(400).json({ message: "No hay comidas resueltas en el plan" });

        const now = new Date();
        const ts = now.toISOString().slice(0, 16).replace("T", " ");
        const planName = `Plan ${client.name} ${ts}`;

        const plan = await store.createPlan({
          userId: clientId,
          name: planName,
          meals,
        });

        if (action === "publish") {
          await store.publishPlan(plan.id);
        }

        log(`B2B plan from text created for client ${clientId} (${meals.length} meals)`, "plans");
        return res.status(201).json({ plan, mealsCount: meals.length });
      }

      const parsed = parseTextPlan(text);
      if (parsed.days.length === 0) return res.status(400).json({ message: "No se detectaron días en el texto. Usa formato 'Día 1', 'Day 1', etc." });

      const mealTypeToSlotMap: Record<string, string> = {
        'Desayuno': 'desayuno', 'Almuerzo': 'almuerzo', 'Merienda': 'merienda', 'Cena': 'cena',
      };

      const matchResults: any[] = [];
      for (const day of parsed.days) {
        for (const meal of day.meals) {
          const wordMatches = findRecipeMatches(meal.recipeName, recipesByCountry);

          const trigramResults = await store.findRecipesBySimilarity(meal.recipeName, {
            country: planCountry,
            mealSlot: mealTypeToSlotMap[meal.type] || null,
            nutritionistId: req.userId!,
            limit: 3,
          });

          const seen = new Set<string>();
          const combined: Array<{ id: string; name: string; score: number; calories: number; macroType: string; confidence: string }> = [];

          for (const m of wordMatches) {
            seen.add(m.recipe.id);
            combined.push({
              id: m.recipe.id, name: m.recipe.name, score: m.score,
              calories: m.recipe.calories, macroType: m.recipe.macroType,
              confidence: m.score >= 80 ? 'high' : m.score >= 50 ? 'medium' : 'low',
            });
          }

          for (const t of trigramResults) {
            if (seen.has(t.id)) {
              const existing = combined.find(c => c.id === t.id);
              if (existing) {
                const trigramPct = Math.round(t.score * 100);
                if (trigramPct > existing.score) {
                  existing.score = trigramPct;
                  existing.confidence = t.score >= 0.75 ? 'high' : t.score >= 0.60 ? 'medium' : 'low';
                }
              }
              continue;
            }
            seen.add(t.id);
            const pct = Math.round(t.score * 100);
            combined.push({
              id: t.id, name: t.name, score: pct,
              calories: t.calories, macroType: t.macroType,
              confidence: t.score >= 0.75 ? 'high' : t.score >= 0.60 ? 'medium' : 'low',
            });
          }

          combined.sort((a, b) => b.score - a.score);
          const topMatches = combined.slice(0, 5);

          const bestMatch = topMatches[0] || null;
          const autoResolved = bestMatch && bestMatch.confidence === 'high' ? bestMatch.id : null;

          const suggestion = !autoResolved && bestMatch && (bestMatch.confidence === 'high' || bestMatch.confidence === 'medium')
            ? { id: bestMatch.id, name: bestMatch.name, score: bestMatch.score, confidence: bestMatch.confidence }
            : null;

          matchResults.push({
            day: day.dayNumber,
            type: meal.type,
            originalText: meal.recipeName,
            matches: topMatches,
            resolved: autoResolved,
            suggestion,
            prescribedGrams: 0,
          });
        }
      }

      res.json({
        parsed: { days: parsed.days.length, totalMeals: matchResults.length },
        meals: matchResults,
        warnings: parsed.warnings,
      });
    } catch (err: any) {
      log(`B2B plan from text error: ${err.message}`, "plans");
      res.status(500).json({ message: "Error al procesar plan desde texto" });
    }
  });

  // ════════════════════════════════════════════
  // B2B NOTIFICATIONS
  // ════════════════════════════════════════════
  app.get("/api/b2b/notifications", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const status = req.query.status as string | undefined;
      const tasks = await store.getReviewTasksByNutritionist(req.userId!, status);
      res.json(tasks);
    } catch (err: any) {
      log(`B2B notifications error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener notificaciones" });
    }
  });

  app.get("/api/b2b/notifications/count", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const reviewCount = await store.getUnreadReviewCount(req.userId!);
      const now = new Date();
      const ownClients = await store.getUsersByCoach(req.userId!);
      const orphaned = await store.getOrphanedB2CClients();
      const seen = new Set(ownClients.map(c => c.id));
      const mergedClients = [...ownClients, ...orphaned.filter(c => !seen.has(c.id))];
      const pendingVerifications = mergedClients.filter(c => !c.staffVerified).length;
      const dueTasks = await store.listTaskEvents({
        nutritionistId: req.userId!,
        from: new Date(0),
        to: now,
        status: "SCHEDULED",
      });
      const alertsCount = pendingVerifications + dueTasks.length;
      res.json({ count: reviewCount + alertsCount, reviewCount, alertsCount });
    } catch (err: any) {
      log(`B2B notifications count error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener conteo de notificaciones" });
    }
  });

  // ════════════════════════════════════════════
  // B2B PLAN REVIEWS
  // ════════════════════════════════════════════
  app.get("/api/b2b/plan-reviews", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const pendingPlans = await store.getPendingReviewPlans(req.userId!);
      res.json(pendingPlans);
    } catch (err: any) {
      log(`B2B plan reviews error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener planes pendientes de revisión" });
    }
  });

  app.get("/api/b2b/plan-reviews/:planId", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const planId = req.params.planId as string;
      const plan = await store.getPlanById(planId);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });

      const clients = await store.getUsersByCoach(req.userId!);
      const clientIds = new Set(clients.map(c => c.id));
      if (!clientIds.has(plan.userId)) {
        return res.status(403).json({ message: "No tienes acceso a este plan" });
      }

      const allRecipes = await store.getAllRecipes();
      const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      const enrichedMeals = latestVersion
        ? (latestVersion.meals as any[]).map(m => ({
            ...m,
            recipe: recipeMap.get(m.recipeId) || null,
          }))
        : [];

      const client = clients.find(c => c.id === plan.userId);
      res.json({ ...plan, enrichedMeals, clientName: client?.name, clientEmail: client?.email });
    } catch (err: any) {
      log(`B2B plan review detail error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener detalle del plan" });
    }
  });

  app.post("/api/b2b/plan-reviews/:planId/approve", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const planId = req.params.planId as string;
      const plan = await store.getPlanById(planId);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });

      const clients = await store.getUsersByCoach(req.userId!);
      const clientIds = new Set(clients.map(c => c.id));
      if (!clientIds.has(plan.userId)) {
        return res.status(403).json({ message: "No tienes acceso a este plan" });
      }

      const { notes } = req.body;
      const updatedPlan = await store.updatePlanStatus(planId, "APPROVED", req.userId!, notes || undefined);

      const task = await store.getReviewTaskByPlanId(planId);
      if (task) {
        await store.updateReviewTaskStatus(task.id, "DONE");
      }

      log(`Plan ${planId} approved by nutritionist ${req.userId}`, "b2b");
      res.json(updatedPlan);
    } catch (err: any) {
      log(`Plan approve error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al aprobar plan" });
    }
  });

  app.post("/api/b2b/plan-reviews/:planId/reject", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const planId = req.params.planId as string;
      const plan = await store.getPlanById(planId);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });

      const clients = await store.getUsersByCoach(req.userId!);
      const clientIds = new Set(clients.map(c => c.id));
      if (!clientIds.has(plan.userId)) {
        return res.status(403).json({ message: "No tienes acceso a este plan" });
      }

      const { notes } = req.body;
      if (!notes || !notes.trim()) {
        return res.status(400).json({ message: "Se requiere un motivo de rechazo" });
      }

      const updatedPlan = await store.updatePlanStatus(planId, "REJECTED", req.userId!, notes);

      const task = await store.getReviewTaskByPlanId(planId);
      if (task) {
        await store.updateReviewTaskStatus(task.id, "DONE");
      }

      log(`Plan ${planId} rejected by nutritionist ${req.userId}`, "b2b");
      res.json(updatedPlan);
    } catch (err: any) {
      log(`Plan reject error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al rechazar plan" });
    }
  });

  // ════════════════════════════════════════════
  // B2B PLAN TEMPLATES
  // ════════════════════════════════════════════
  app.get("/api/b2b/templates", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      if (req.userRole === "ADMIN") {
        const templates = await store.getAllTemplatesForAdmin();
        const withAssignments = await Promise.all(templates.map(async (t) => {
          const assignments = await store.getTemplateAssignments(t.id);
          return { ...t, assignments };
        }));
        return res.json(withAssignments);
      }
      const own = await store.getTemplatesByCoach(req.userId!);
      const assigned = await store.getAssignedTemplatesForNutritionist(req.userId!);
      const ownIds = new Set(own.map(t => t.id));
      const filteredAssigned = assigned.filter(a => !ownIds.has(a.id));
      res.json({ own, assigned: filteredAssigned });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener plantillas" });
    }
  });

  app.get("/api/b2b/templates/:id", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (req.userRole === "ADMIN") return res.json(t);
      if (t.coachId === req.userId) return res.json(t);
      const assigned = await store.getAssignedTemplatesForNutritionist(req.userId!);
      if (assigned.some(a => a.id === t.id)) return res.json(t);
      return res.status(403).json({ message: "Sin acceso" });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener plantilla" });
    }
  });

  app.post("/api/b2b/templates", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { name, description, macroType, mealsPerDay, meals, tags } = req.body;
      if (!name) return res.status(400).json({ message: "Nombre es requerido" });
      const template = await store.createTemplate({
        coachId: req.userId!, name, description, macroType,
        mealsPerDay, meals: meals || [], tags,
        isGlobal: false,
      });
      log(`[TEMPLATE] created id=${template.id} by=${req.userId} role=${req.userRole}`, "b2b");
      res.status(201).json(template);
    } catch (err: any) {
      log(`Create template error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear plantilla" });
    }
  });

  app.post("/api/b2b/templates/from-plan/:planId", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.planId as string);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      const latestVersion = plan.versions.sort((a, b) => b.version - a.version)[0];
      if (!latestVersion) return res.status(400).json({ message: "Plan sin versiones" });
      const { name, description, tags } = req.body;
      const template = await store.createTemplate({
        coachId: req.userId!,
        name: name || `Plantilla de ${plan.name}`,
        description: description || "",
        macroType: plan.macroType || "BALANCED",
        mealsPerDay: new Set((latestVersion.meals as any[]).filter(m => m.day === 1).map(m => m.type)).size || 3,
        meals: latestVersion.meals as any[],
        tags: tags || [],
      });
      res.status(201).json(template);
    } catch (err: any) {
      log(`Template from plan error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear plantilla desde plan" });
    }
  });

  app.post("/api/b2b/templates/:id/duplicate", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (t.coachId !== req.userId && req.userRole !== "ADMIN") {
        const assigned = await store.getAssignedTemplatesForNutritionist(req.userId!);
        if (!assigned.some(a => a.id === t.id)) return res.status(403).json({ message: "Sin acceso" });
      }
      const dup = await store.duplicateTemplate(t.id, req.userId!, req.body.name);
      if (!dup) return res.status(500).json({ message: "Error al duplicar" });
      res.status(201).json(dup);
    } catch (err: any) {
      log(`Duplicate template error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al duplicar plantilla" });
    }
  });

  app.post("/api/b2b/templates/:id/fork", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (t.coachId === req.userId) return res.status(400).json({ message: "Ya eres el dueño de esta plantilla" });
      const forked = await store.forkTemplate(t.id, req.userId!);
      if (!forked) return res.status(500).json({ message: "Error al crear fork" });
      log(`[TEMPLATE] forked original=${t.id} fork=${forked.id} by=${req.userId}`, "b2b");
      res.status(201).json(forked);
    } catch (err: any) {
      log(`Fork template error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al personalizar plantilla" });
    }
  });

  app.post("/api/b2b/templates/:id/archive", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (t.coachId !== req.userId && req.userRole !== "ADMIN") return res.status(403).json({ message: "Sin acceso" });
      const ok = await store.archiveTemplate(req.params.id as string, t.coachId);
      if (!ok) return res.status(404).json({ message: "Plantilla no encontrada" });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al archivar plantilla" });
    }
  });

  app.post("/api/b2b/templates/:id/assign", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { nutritionistIds } = req.body;
      if (!Array.isArray(nutritionistIds) || nutritionistIds.length === 0) {
        return res.status(400).json({ message: "Selecciona al menos un nutricionista" });
      }
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      const results = [];
      for (const nId of nutritionistIds) {
        const a = await store.assignTemplateToNutritionist(t.id, nId, req.userId!);
        results.push(a);
      }
      log(`[TEMPLATE] assigned id=${t.id} to ${nutritionistIds.length} nutritionists by=${req.userId}`, "admin");
      res.json({ ok: true, assignments: results });
    } catch (err: any) {
      log(`Assign template error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al asignar plantilla" });
    }
  });

  app.delete("/api/b2b/templates/:id/assign/:nutritionistId", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      await store.unassignTemplateFromNutritionist(req.params.id as string, req.params.nutritionistId as string);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al desasignar" });
    }
  });

  app.get("/api/b2b/templates/:id/assignments", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const assignments = await store.getTemplateAssignments(req.params.id as string);
      res.json(assignments);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener asignaciones" });
    }
  });

  app.post("/api/b2b/templates/:id/apply/:clientId", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const template = await store.getTemplateById(req.params.id as string);
      if (!template) return res.status(404).json({ message: "Plantilla no encontrada" });

      if (req.userRole === "B2B") {
        const isOwner = template.coachId === req.userId;
        if (!isOwner) {
          const assigned = await store.getAssignedTemplatesForNutritionist(req.userId!);
          if (!assigned.some(a => a.id === template.id)) {
            return res.status(403).json({ message: "Sin acceso a esta plantilla" });
          }
        }
      }

      const clientId = req.params.clientId as string;
      let client: any = null;
      if (req.userRole === "ADMIN") {
        client = await store.getUserById(clientId);
        if (!client || client.role !== "B2C") client = null;
      } else {
        const result = await ensureClientAccess(clientId, req.userId!, false);
        client = result.client;
      }
      if (!client) return res.status(404).json({ message: "Cliente no encontrado" });

      const clientProfile = await store.getProfileByUserId(clientId);
      if (!clientProfile?.country) {
        return res.status(400).json({ message: "El cliente no tiene país configurado. Completá su perfil primero.", errorCode: "NO_COUNTRY" });
      }

      const now = new Date();
      const ts = now.toISOString().slice(0, 16).replace("T", " ");
      const planName = `${template.name} – ${ts}`;

      const plan = await store.createPlan({
        userId: clientId,
        name: planName,
        macroType: template.macroType || "BALANCED",
        meals: template.meals as any[],
      });

      log(`[TEMPLATE] applied id=${template.id} to client=${clientId} plan=${plan.id} by=${req.userId}`, "b2b");
      log(`Template "${template.name}" applied to client ${clientId} → plan ${plan.id} (${planName})`, "b2b");
      res.status(201).json(plan);
    } catch (err: any) {
      log(`Apply template error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al aplicar plantilla" });
    }
  });

  app.put("/api/b2b/templates/:id", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const existing = await store.getTemplateById(req.params.id as string);
      if (!existing) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (existing.coachId !== req.userId && req.userRole !== "ADMIN") {
        return res.status(403).json({ message: "No puedes editar esta plantilla. Usá 'Personalizar' para crear tu copia." });
      }
      if (req.userRole === "ADMIN") {
        const updated = await store.updateTemplate(existing.id, existing.coachId, req.body);
        return res.json(updated || existing);
      }
      const updated = await store.updateTemplate(req.params.id as string, req.userId!, req.body);
      if (!updated) return res.status(404).json({ message: "Plantilla no encontrada" });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar plantilla" });
    }
  });

  app.delete("/api/b2b/templates/:id", authMiddleware, requireRole("B2B", "ADMIN"), async (req: AuthRequest, res) => {
    try {
      const t = await store.getTemplateById(req.params.id as string);
      if (!t) return res.status(404).json({ message: "Plantilla no encontrada" });
      if (t.coachId !== req.userId && req.userRole !== "ADMIN") return res.status(403).json({ message: "Sin acceso" });
      await store.deleteTemplate(req.params.id as string, t.coachId);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar plantilla" });
    }
  });

  // ════════════════════════════════════════════
  // B2B COACH NOTES (workflow)
  // ════════════════════════════════════════════
  app.get("/api/b2b/clients/:clientId/notes", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const notes = await store.getNotesByClient(req.userId!, req.params.clientId as string);
      res.json(notes);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener notas" });
    }
  });

  app.post("/api/b2b/clients/:clientId/notes", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { type, content } = req.body;
      if (!content) return res.status(400).json({ message: "Contenido es requerido" });
      const note = await store.createNote({
        coachId: req.userId!, clientId: req.params.clientId as string,
        type: type || "note", content,
      });
      res.status(201).json(note);
    } catch (err: any) {
      res.status(500).json({ message: "Error al crear nota" });
    }
  });

  app.delete("/api/b2b/notes/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      await store.deleteNote(req.params.id as string, req.userId!);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar nota" });
    }
  });

  // ════════════════════════════════════════════
  // B2B ALERTS / TRIGGERS
  // ════════════════════════════════════════════
  app.get("/api/b2b/risk-alerts", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const includeResolved = req.query.resolved === "true";
      const alertsList = await store.getAlertsByCoach(req.userId!, includeResolved);
      res.json(alertsList);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener alertas" });
    }
  });

  app.post("/api/b2b/alerts/:id/resolve", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const resolved = await store.resolveAlert(req.params.id as string, req.userId!);
      if (!resolved) return res.status(404).json({ message: "Alerta no encontrada" });
      res.json(resolved);
    } catch (err: any) {
      res.status(500).json({ message: "Error al resolver alerta" });
    }
  });

  app.delete("/api/b2b/alerts/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      await store.deleteAlert(req.params.id as string, req.userId!);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar alerta" });
    }
  });

  // Trigger scan: run risk analysis for all clients
  app.post("/api/b2b/triggers/scan", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clients = await store.getUsersByCoach(req.userId!);
      const newAlerts: any[] = [];

      for (const client of clients) {
        const profile = await store.getProfileByUserId(client.id);
        const clientPlans = await store.getPlansByUser(client.id);
        const checkIns = await store.getCheckInsByUser(client.id);
        const tracking = await store.getAllMealTrackingForUser(client.id);

        // No active plan
        if (clientPlans.length === 0) {
          newAlerts.push(await store.createAlert({
            coachId: req.userId!, clientId: client.id,
            type: "no_plan", severity: "info",
            title: `${client.name}: Sin plan activo`,
            message: `${client.name} no tiene ningún plan nutricional asignado.`,
          }));
          continue;
        }

        // Low compliance
        const latestPlan = clientPlans[clientPlans.length - 1];
        const planDetail = await store.getPlanById(latestPlan.id);
        if (planDetail) {
          const latestVersion = planDetail.versions.sort((a, b) => b.version - a.version)[0];
          if (latestVersion) {
            const totalMeals = (latestVersion.meals as any[]).length;
            const completedMeals = tracking.filter(t => t.planId === latestPlan.id && t.completed).length;
            const compliancePct = totalMeals > 0 ? Math.round((completedMeals / totalMeals) * 100) : 0;
            if (compliancePct < 40 && compliancePct > 0) {
              newAlerts.push(await store.createAlert({
                coachId: req.userId!, clientId: client.id,
                type: "low_compliance", severity: "warning",
                title: `${client.name}: Adherencia baja (${compliancePct}%)`,
                message: `Solo ${completedMeals} de ${totalMeals} comidas completadas en el plan actual.`,
              }));
            }

            // High dislike rate
            const dislikes = tracking.filter(t => t.planId === latestPlan.id && t.feedback === "dislike").length;
            if (dislikes >= 3) {
              newAlerts.push(await store.createAlert({
                coachId: req.userId!, clientId: client.id,
                type: "high_dislike", severity: "warning",
                title: `${client.name}: ${dislikes} comidas rechazadas`,
                message: `El paciente ha marcado ${dislikes} comidas como "no me gusta". Considere ajustar el plan.`,
              }));
            }
          }
        }

        // No check-in in 14+ days
        if (checkIns.length > 0) {
          const latestCheckIn = checkIns.sort((a, b) => b.date.localeCompare(a.date))[0];
          const daysSince = Math.floor((Date.now() - new Date(latestCheckIn.date).getTime()) / (1000 * 60 * 60 * 24));
          if (daysSince >= 14) {
            newAlerts.push(await store.createAlert({
              coachId: req.userId!, clientId: client.id,
              type: "missed_checkin", severity: "info",
              title: `${client.name}: Sin check-in hace ${daysSince} días`,
              message: `Último check-in: ${latestCheckIn.date}. Considere contactar al paciente.`,
            }));
          }

          // Weight spike (>3% change between last 2 check-ins)
          if (checkIns.length >= 2) {
            const sorted = checkIns.filter(c => c.weight).sort((a, b) => b.date.localeCompare(a.date));
            if (sorted.length >= 2 && sorted[0].weight && sorted[1].weight) {
              const changePct = Math.abs((sorted[0].weight - sorted[1].weight) / sorted[1].weight * 100);
              if (changePct > 3) {
                const direction = sorted[0].weight > sorted[1].weight ? "aumento" : "disminución";
                newAlerts.push(await store.createAlert({
                  coachId: req.userId!, clientId: client.id,
                  type: "weight_spike", severity: "warning",
                  title: `${client.name}: ${direction} de peso ${changePct.toFixed(1)}%`,
                  message: `Peso cambió de ${sorted[1].weight}kg a ${sorted[0].weight}kg (${direction}).`,
                }));
              }
            }
          }
        } else if (profile?.age) {
          newAlerts.push(await store.createAlert({
            coachId: req.userId!, clientId: client.id,
            type: "missed_checkin", severity: "info",
            title: `${client.name}: Sin check-ins registrados`,
            message: `El paciente tiene perfil pero nunca ha registrado un check-in.`,
          }));
        }
      }

      res.json({ scanned: clients.length, newAlerts: newAlerts.length, alerts: newAlerts });
    } catch (err: any) {
      log(`Trigger scan error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al escanear triggers" });
    }
  });

  // ════════════════════════════════════════════
  // B2B RISK DASHBOARD
  // ════════════════════════════════════════════
  app.get("/api/b2b/dashboard", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clients = await store.getUsersByCoach(req.userId!);
      const alertsList = await store.getAlertsByCoach(req.userId!, false);
      const templates = await store.getTemplatesByCoach(req.userId!);

      const clientsRisk = await Promise.all(clients.map(async (client) => {
        const profile = await store.getProfileByUserId(client.id);
        const clientPlans = await store.getPlansByUser(client.id);
        const checkIns = await store.getCheckInsByUser(client.id);
        const tracking = await store.getAllMealTrackingForUser(client.id);

        let compliancePct = 0;
        let latestPlanName = null;
        let latestPlanStatus = null;
        let dislikes = 0;

        if (clientPlans.length > 0) {
          const latestPlan = clientPlans[clientPlans.length - 1];
          latestPlanName = latestPlan.name;
          latestPlanStatus = latestPlan.status;
          const planDetail = await store.getPlanById(latestPlan.id);
          if (planDetail) {
            const latestVersion = planDetail.versions.sort((a, b) => b.version - a.version)[0];
            if (latestVersion) {
              const totalMeals = (latestVersion.meals as any[]).length;
              const completed = tracking.filter(t => t.planId === latestPlan.id && t.completed).length;
              compliancePct = totalMeals > 0 ? Math.round((completed / totalMeals) * 100) : 0;
              dislikes = tracking.filter(t => t.planId === latestPlan.id && t.feedback === "dislike").length;
            }
          }
        }

        const latestCheckIn = checkIns.length > 0
          ? checkIns.sort((a, b) => b.date.localeCompare(a.date))[0]
          : null;

        let riskLevel: "LOW" | "MEDIUM" | "HIGH" = "LOW";
        const riskFactors: string[] = [];
        if (clientPlans.length === 0) { riskLevel = "HIGH"; riskFactors.push("Sin plan"); }
        if (compliancePct > 0 && compliancePct < 30) { riskLevel = "HIGH"; riskFactors.push("Adherencia <30%"); }
        else if (compliancePct > 0 && compliancePct < 60) {
          if (riskLevel !== "HIGH") riskLevel = "MEDIUM";
          riskFactors.push("Adherencia <60%");
        }
        if (!profile?.age) { if (riskLevel !== "HIGH") riskLevel = "MEDIUM"; riskFactors.push("Perfil incompleto"); }
        if (dislikes >= 3) { if (riskLevel !== "HIGH") riskLevel = "MEDIUM"; riskFactors.push(`${dislikes} rechazos`); }

        const clientAlerts = alertsList.filter(a => a.clientId === client.id);

        return {
          id: client.id, name: client.name, email: client.email,
          profileComplete: !!profile?.age,
          latestPlanName, latestPlanStatus,
          compliancePct, dislikes,
          riskLevel, riskFactors,
          checkInCount: checkIns.length,
          lastCheckInDate: latestCheckIn?.date || null,
          lastCheckInWeight: latestCheckIn?.weight || null,
          alertCount: clientAlerts.length,
        };
      }));

      const summary = {
        totalClients: clients.length,
        highRisk: clientsRisk.filter(c => c.riskLevel === "HIGH").length,
        mediumRisk: clientsRisk.filter(c => c.riskLevel === "MEDIUM").length,
        lowRisk: clientsRisk.filter(c => c.riskLevel === "LOW").length,
        totalAlerts: alertsList.length,
        totalTemplates: templates.length,
      };

      res.json({ summary, clients: clientsRisk, alerts: alertsList.slice(0, 10) });
    } catch (err: any) {
      log(`Dashboard error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al cargar dashboard" });
    }
  });

  // ════════════════════════════════════════════
  // B2B REPORTS
  // ════════════════════════════════════════════
  app.get("/api/b2b/clients/:clientId/report", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.clientId as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, false);
      if (!client) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }

      const profile = await store.getProfileByUserId(clientId);
      const clientPlans = await store.getPlansByUser(clientId);
      const checkIns = await store.getCheckInsByUser(clientId);
      const tracking = await store.getAllMealTrackingForUser(clientId);
      const notes = await store.getNotesByClient(req.userId!, clientId);
      const clientAlerts = await store.getAlertsByClient(req.userId!, clientId);

      let planAnalysis: any = null;
      if (clientPlans.length > 0) {
        const latestPlan = clientPlans[clientPlans.length - 1];
        const planDetail = await store.getPlanById(latestPlan.id);
        if (planDetail) {
          const latestVersion = planDetail.versions.sort((a, b) => b.version - a.version)[0];
          const allRecipes = await store.getAllRecipes();
          const recipeMap = new Map(allRecipes.map(r => [r.id, r]));
          const planTracking = tracking.filter(t => t.planId === latestPlan.id);

          if (latestVersion) {
            const totalMeals = (latestVersion.meals as any[]).length;
            const completed = planTracking.filter(t => t.completed).length;
            const dislikes = planTracking.filter(t => t.feedback === "dislike").length;
            const likes = planTracking.filter(t => t.feedback === "like").length;

            const dailyData = [];
            for (let day = 1; day <= 7; day++) {
              const dayMeals = (latestVersion.meals as any[]).filter(m => m.day === day);
              const dayCompleted = dayMeals.filter(m =>
                planTracking.find(t => t.day === m.day && t.mealType === m.type && t.completed)
              );
              let dayCalories = 0;
              for (const m of dayCompleted) {
                const recipe = recipeMap.get(m.recipeId);
                if (recipe) dayCalories += recipe.calories;
              }
              dailyData.push({
                day,
                totalMeals: dayMeals.length,
                completedMeals: dayCompleted.length,
                completionPct: dayMeals.length > 0 ? Math.round((dayCompleted.length / dayMeals.length) * 100) : 0,
                caloriesConsumed: dayCalories,
              });
            }

            let dailyTarget = 0;
            if (profile) {
              const tInputs = profileToTargetInputs(profile);
              if (tInputs) { dailyTarget = calculateTargets(tInputs).targetKcal; }
            }

            planAnalysis = {
              planName: latestPlan.name,
              planStatus: latestPlan.status,
              totalMeals, completed, dislikes, likes,
              compliancePct: totalMeals > 0 ? Math.round((completed / totalMeals) * 100) : 0,
              versionCount: planDetail.versions.length,
              dailyData,
              dailyCalorieTarget: dailyTarget,
            };
          }
        }
      }

      const sortedCheckIns = checkIns.sort((a, b) => a.date.localeCompare(b.date));
      const weightProgression = sortedCheckIns.filter(c => c.weight).map(c => ({
        date: c.date,
        weight: c.weight,
        fatMassKg: c.fatMassKg,
        muscleMassKg: c.muscleMassKg,
        waistCm: c.waistCm,
      }));

      const initialWeight = weightProgression.length > 0 ? weightProgression[0].weight : null;
      const currentWeight = weightProgression.length > 0 ? weightProgression[weightProgression.length - 1].weight : null;
      const weightChange = initialWeight && currentWeight ? currentWeight - initialWeight : null;

      res.json({
        client: { id: client.id, name: client.name, email: client.email },
        profile: profile ? {
          age: profile.age, sex: profile.sex,
          height: profile.height, weight: profile.weight,
          goal: profile.goal, activityLevel: profile.activityLevel,
          calorieTargetKcal: profile.calorieTargetKcal,
          conditions: profile.conditions,
        } : null,
        planAnalysis,
        weightProgression,
        weightChange,
        checkInCount: checkIns.length,
        planCount: clientPlans.length,
        notes: notes.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
        alerts: clientAlerts,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      log(`Report error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al generar reporte" });
    }
  });

  // ════════════════════════════════════════════
  // B2B CHALLENGES
  // ════════════════════════════════════════════
  app.get("/api/b2b/challenges", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const chs = await store.getChallengesByCoach(req.userId!);
      const result = await Promise.all(chs.map(async (c) => {
        const rules = await store.getRulesForChallenge(c.id);
        const assignments = await store.getAssignmentsForChallenge(c.id);
        return { ...c, rules, assignmentCount: assignments.length, completedCount: assignments.filter(a => a.status === "completed").length };
      }));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener retos" });
    }
  });

  app.post("/api/b2b/challenges", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { name, description, audience, audienceUserIds, durationDays, xpReward, rules } = req.body;
      if (!name) return res.status(400).json({ message: "Nombre requerido" });
      const challenge = await store.createChallenge({
        createdBy: req.userId!,
        name, description, audience: audience || "all",
        audienceUserIds: audienceUserIds || [],
        durationDays: durationDays || 7,
        xpReward: xpReward || 100,
        status: "active",
      });
      if (rules && Array.isArray(rules) && rules.length > 0) {
        await store.setRulesForChallenge(challenge.id, rules.map((r: any) => ({
          challengeId: challenge.id,
          ruleType: r.ruleType,
          operator: r.operator || ">=",
          value: r.value,
          durationDays: r.durationDays,
        })));
      }
      const clients = await store.getUsersByCoach(req.userId!);
      let targetClients = clients;
      if (audience === "individual" && audienceUserIds?.length > 0) {
        targetClients = clients.filter(c => audienceUserIds.includes(c.id));
      }
      const endsAt = new Date();
      endsAt.setDate(endsAt.getDate() + (durationDays || 7));
      for (const client of targetClients) {
        await store.createAssignment({
          challengeId: challenge.id,
          userId: client.id,
          status: "active",
          progressJson: {},
          startedAt: new Date(),
          endsAt,
        });
      }
      const finalRules = await store.getRulesForChallenge(challenge.id);
      res.status(201).json({ ...challenge, rules: finalRules, assignedCount: targetClients.length });
    } catch (err: any) {
      log(`Challenge create error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear reto" });
    }
  });

  app.put("/api/b2b/challenges/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { name, description, xpReward, rules, status } = req.body;
      const cId = req.params.id as string;
      const updated = await store.updateChallenge(cId, { name, description, xpReward, status });
      if (!updated) return res.status(404).json({ message: "Reto no encontrado" });
      if (rules && Array.isArray(rules)) {
        await store.setRulesForChallenge(cId, rules.map((r: any) => ({
          challengeId: cId,
          ruleType: r.ruleType,
          operator: r.operator || ">=",
          value: r.value,
          durationDays: r.durationDays,
        })));
      }
      const finalRules = await store.getRulesForChallenge(cId);
      res.json({ ...updated, rules: finalRules });
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar reto" });
    }
  });

  app.delete("/api/b2b/challenges/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      await store.deleteChallenge(req.params.id as string);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al eliminar reto" });
    }
  });

  app.get("/api/b2b/clients/:clientId/challenges", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const assignments = await store.getAssignmentsByClient(req.params.clientId as string, req.userId!);
      res.json(assignments);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener retos del paciente" });
    }
  });

  app.post("/api/b2b/clients/:clientId/challenges/:challengeId/assign", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const challenge = await store.getChallengeById(req.params.challengeId as string);
      if (!challenge) return res.status(404).json({ message: "Reto no encontrado" });
      const endsAt = new Date();
      endsAt.setDate(endsAt.getDate() + (challenge.durationDays || 7));
      const assignment = await store.createAssignment({
        challengeId: req.params.challengeId as string,
        userId: req.params.clientId as string,
        status: "active",
        progressJson: {},
        startedAt: new Date(),
        endsAt,
      });
      res.status(201).json(assignment);
    } catch (err: any) {
      res.status(500).json({ message: "Error al asignar reto" });
    }
  });

  app.delete("/api/b2b/assignments/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      await store.deleteAssignment(req.params.id as string);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al desasignar reto" });
    }
  });

  // ════════════════════════════════════════════
  // B2B VERIFICATION & SETTINGS
  // ════════════════════════════════════════════
  app.post("/api/b2b/clients/:id/verify", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.id as string;
      const { client } = await ensureClientAccess(clientId, req.userId!, true);
      if (!client) return res.status(404).json({ message: "Cliente no encontrado" });

      const updated = await store.verifyUser(clientId, req.userId!);
      if (!updated) return res.status(404).json({ message: "Cliente no encontrado" });
      res.json(updated);
    } catch (err: any) {
      log(`Verify user error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al verificar usuario" });
    }
  });

  app.post("/api/b2b/clients/:id/claim", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clientId = req.params.id as string;
      const client = await store.getUserById(clientId);
      if (!client || client.role !== "B2C") return res.status(404).json({ message: "Cliente no encontrado" });

      const validCoach = await store.isValidCoach(client.coachId);
      if (validCoach && client.coachId !== req.userId) {
        return res.status(403).json({ message: "Este cliente ya tiene un nutricionista asignado" });
      }

      const updated = await store.reassignClient(clientId, req.userId!);
      log(`B2B coach ${req.userId} claimed client ${clientId} (prev coachId: ${client.coachId})`, "b2b");
      res.json({ success: true, client: updated });
    } catch (err: any) {
      log(`Claim client error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al tomar cliente" });
    }
  });

  app.get("/api/b2b/settings/access-hours", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const hours = await store.getUnverifiedAccessHours();
      res.json({ hours });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener configuración" });
    }
  });

  app.put("/api/b2b/settings/access-hours", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { hours } = req.body;
      if (hours === undefined || typeof hours !== "number" || hours < 1) {
        return res.status(400).json({ message: "hours debe ser un número mayor a 0" });
      }
      await store.setConfigValue("unverifiedAccessHours", String(hours));
      res.json({ hours });
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar configuración" });
    }
  });

  // ─── B2B TASK EVENTS ───
  app.post("/api/b2b/tasks", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { clientId, type, scheduledAt, notes } = req.body;
      if (!clientId || !type || !scheduledAt) {
        return res.status(400).json({ message: "clientId, type y scheduledAt son obligatorios" });
      }
      const validTypes = ["FOLLOW_UP", "CALL", "ADJUSTMENT"];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ message: `type debe ser uno de: ${validTypes.join(", ")}` });
      }
      const event = await store.createTaskEvent({
        clientId,
        nutritionistId: req.userId!,
        type,
        scheduledAt: new Date(scheduledAt),
        notes: notes ?? null,
      });
      res.status(201).json(event);
    } catch (err: any) {
      log(`Create task event error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al crear tarea" });
    }
  });

  app.get("/api/b2b/tasks", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { from, to, status, type, clientId } = req.query as Record<string, string>;
      if (!from || !to) {
        return res.status(400).json({ message: "from y to son obligatorios" });
      }
      const events = await store.listTaskEvents({
        nutritionistId: req.userId!,
        from: new Date(from),
        to: new Date(to),
        status: status as any,
        type: type as any,
        clientId,
      });
      const clients = await store.getUsersByCoach(req.userId!);
      const clientMap = new Map(clients.map(c => [c.id, c]));
      const enriched = events.map(e => ({
        ...e,
        clientName: clientMap.get(e.clientId)?.name || e.clientId,
      }));
      res.json(enriched);
    } catch (err: any) {
      log(`List task events error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al listar tareas" });
    }
  });

  app.patch("/api/b2b/tasks/:id", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { scheduledAt, status, notes } = req.body;
      const updateData: any = {};
      if (scheduledAt !== undefined) updateData.scheduledAt = new Date(scheduledAt);
      if (status !== undefined) {
        const validStatuses = ["SCHEDULED", "DONE", "CANCELLED"];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ message: `status debe ser uno de: ${validStatuses.join(", ")}` });
        }
        updateData.status = status;
      }
      if (notes !== undefined) updateData.notes = notes;
      const event = await store.updateTaskEvent(req.params.id, updateData);
      if (!event) return res.status(404).json({ message: "Tarea no encontrada" });
      res.json(event);
    } catch (err: any) {
      log(`Update task event error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al actualizar tarea" });
    }
  });

  // ─── B2B ALERTS DASHBOARD ───
  app.get("/api/b2b/alerts", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const now = new Date();
      const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const ownClients = await store.getUsersByCoach(req.userId!);
      const orphaned = await store.getOrphanedB2CClients();
      const seen = new Set(ownClients.map(c => c.id));
      const allClients = [...ownClients, ...orphaned.filter(c => !seen.has(c.id))];
      const orphanedIds = new Set(orphaned.map(c => c.id));
      const accessHours = await store.getUnverifiedAccessHours();

      const pendingVerifications = allClients
        .filter(c => !c.staffVerified)
        .map(c => {
          const deadline = c.createdAt ? new Date(c.createdAt.getTime() + accessHours * 3600000) : null;
          const hoursRemaining = deadline ? Math.max(0, (deadline.getTime() - now.getTime()) / 3600000) : null;
          return { id: c.id, name: c.name, email: c.email, createdAt: c.createdAt, hoursRemaining: hoursRemaining !== null ? Math.round(hoursRemaining * 10) / 10 : null, expired: hoursRemaining !== null && hoursRemaining <= 0, isOrphaned: orphanedIds.has(c.id) };
        });

      const clientMap = new Map(allClients.map(c => [c.id, c]));
      const enrichTasks = (tasks: any[]) => tasks.map(t => ({
        ...t,
        clientName: clientMap.get(t.clientId)?.name || t.clientId,
      }));

      const dueTasks = enrichTasks(await store.listTaskEvents({
        nutritionistId: req.userId!,
        from: new Date(0),
        to: now,
        status: "SCHEDULED",
      }));

      const upcomingTasks = enrichTasks(await store.listTaskEvents({
        nutritionistId: req.userId!,
        from: now,
        to: in24h,
        status: "SCHEDULED",
      }));

      res.json({ pendingVerifications, dueTasks, upcomingTasks });
    } catch (err: any) {
      log(`B2B alerts error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error al obtener alertas" });
    }
  });

  app.post("/api/b2b/challenges/evaluate-all", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const clients = await store.getUsersByCoach(req.userId!);
      const allResults: any[] = [];
      for (const client of clients) {
        const results = await evaluateUserChallenges(client.id);
        allResults.push({ clientId: client.id, clientName: client.name, results });
      }
      res.json(allResults);
    } catch (err: any) {
      log(`B2B eval error: ${err.message}`, "b2b");
      res.status(500).json({ message: "Error en evaluación masiva" });
    }
  });

  // ════════════════════════════════════════════
  // FRIDGE VISION
  // ════════════════════════════════════════════
  const fridgeScanRateLimit = new Map<string, { count: number; resetAt: number }>();
  const FRIDGE_SCAN_MAX_PER_DAY = 10;

  const checkFridgeScanRateLimit = (userId: string): boolean => {
    const now = Date.now();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const entry = fridgeScanRateLimit.get(userId);
    if (!entry || now >= entry.resetAt) {
      fridgeScanRateLimit.set(userId, { count: 1, resetAt: startOfDay.getTime() + 24 * 60 * 60 * 1000 });
      return true;
    }
    if (entry.count >= FRIDGE_SCAN_MAX_PER_DAY) return false;
    entry.count++;
    return true;
  };

  const fridgeImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Formato no permitido. Usa JPEG, PNG o WebP.'));
      }
    },
  });

  app.post("/api/vision/fridge", authMiddleware, (req: AuthRequest, res) => {
    fridgeImageUpload.single('image')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ message: 'El archivo excede el límite de 5 MB.' });
        }
        return res.status(400).json({ message: err.message || 'Error al subir imagen.' });
      }
      if (!req.file) {
        return res.status(400).json({ message: 'No se recibió ninguna imagen.' });
      }

      if (!checkFridgeScanRateLimit(req.userId!)) {
        return res.status(429).json({ message: 'Has alcanzado el límite de 10 escaneos por día. Intenta mañana.' });
      }

      try {
        const imageBase64 = req.file.buffer.toString('base64');
        const ingredients = await analyzeIngredients(imageBase64);
        res.json({ ingredients });
      } catch (err: any) {
        log(`Fridge vision error: ${err.message}`, "vision");
        res.status(500).json({ message: 'Error al analizar la imagen.' });
      }
    });
  });

  app.post("/api/recipes/recommend-from-fridge", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const { detectedIngredients, preferredIngredient, mealSlot, timeAvailableMin } = req.body;

      if (!Array.isArray(detectedIngredients) || !mealSlot || !timeAvailableMin) {
        return res.status(400).json({ message: 'detectedIngredients, mealSlot y timeAvailableMin son requeridos.' });
      }

      const profile = await store.getProfileByUserId(req.userId!);
      const userCountry = profile?.country || null;
      const userConditions = profile?.conditions || [];

      const fridgeUser = await store.getUserById(req.userId!);
      const allRecipes = await store.getRecipesForPatient(fridgeUser?.coachId || null);
      const exclusions = getCulturalExclusions(profile);

      const conditionToPathologyKey: Record<string, string> = {
        'Diabetes Tipo 2': 'notForDiabetes2',
        'Hipertensión': 'notForHypertension',
        'Celiaquía': 'notForCeliac',
        'Intolerancia a Lactosa': 'notForLactoseIntolerance',
        'Hiperuricemia / Gota': 'notForGout',
      };

      const detectedNames = detectedIngredients.map((i: any) => (i.name || '').toLowerCase());

      const filtered = allRecipes.filter((recipe: any) => {
        if (recipe.prepTimeMin != null && recipe.prepTimeMin > timeAvailableMin) return false;

        if (recipe.country && recipe.country !== 'GLOBAL' && userCountry && recipe.country !== userCountry) return false;

        if (recipeViolatesPrefs(recipe, exclusions)) return false;

        const pathChecks = (recipe.pathologyChecks || {}) as Record<string, boolean>;
        for (const cond of userConditions) {
          const key = conditionToPathologyKey[cond as string];
          if (key && pathChecks[key]) return false;
        }

        return true;
      });

      function scoreRecipe(recipe: any): number {
        let score = 0;
        const recipeIngredients = (recipe.ingredients || []) as any[];
        const recipeIngredientNames = recipeIngredients.map((i: any) => (i.name || '').toLowerCase());

        for (const detected of detectedNames) {
          if (recipeIngredientNames.some((rn: string) => rn.includes(detected) || detected.includes(rn))) {
            score += 2;
          }
        }

        if (preferredIngredient) {
          const preferred = preferredIngredient.toLowerCase();
          if (recipeIngredientNames.some((rn: string) => rn.includes(preferred) || preferred.includes(rn))) {
            score += 3;
          }
        }

        if (profile?.calorieTargetKcal && profile?.mealsPerDay) {
          const targetPerMeal = profile.calorieTargetKcal / (profile.mealsPerDay || 3);
          const calDiff = Math.abs((recipe.calories || 0) - targetPerMeal);
          const calScore = Math.max(0, 5 - Math.floor(calDiff / 100));
          score += calScore;
        }

        return score;
      }

      const scored = filtered.map((r: any) => ({ recipe: r, score: scoreRecipe(r) }));
      scored.sort((a, b) => b.score - a.score);

      const top3 = scored.slice(0, 3).map(s => s.recipe);
      const mainRecipe = top3[0] || null;
      const alternatives = top3.slice(1);

      let generatedRecipe: any = null;

      if (top3.length < 3) {
        try {
          const ingredientsList = detectedIngredients.map((i: any) => i.name).join(', ');
          const response = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
              {
                role: "user",
                content: `Genera una receta nutritiva para ${mealSlot} usando estos ingredientes principales del refrigerador: ${ingredientsList}.
${preferredIngredient ? `Preferiblemente incluye: ${preferredIngredient}.` : ''}
Tiempo máximo de preparación: ${timeAvailableMin} minutos.
${userCountry ? `País del usuario: ${userCountry}. Adapta la receta a la cocina local.` : ''}

Responde ÚNICAMENTE con un JSON con esta estructura (sin markdown):
{
  "name": "Nombre de la receta",
  "description": "Descripción breve",
  "prepTimeMin": número,
  "difficulty": "fácil|media|difícil",
  "calories": número estimado,
  "protein": número en gramos,
  "carbs": número en gramos,
  "fat": número en gramos,
  "ingredients": [{"name": "ingrediente", "quantity": número, "unit": "unidad"}],
  "steps": ["paso 1", "paso 2"],
  "isGenerated": true
}`,
              },
            ],
            max_tokens: 1000,
          });

          const content = response.choices[0]?.message?.content?.trim() || "{}";
          let parsed: any = {};
          try {
            parsed = JSON.parse(content);
          } catch {
            const match = content.match(/\{[\s\S]*\}/);
            if (match) parsed = JSON.parse(match[0]);
          }
          if (parsed.name) {
            generatedRecipe = { ...parsed, id: `generated_${Date.now()}`, isGenerated: true };
          }
        } catch (genErr: any) {
          log(`Recipe generation error: ${genErr.message}`, "vision");
        }
      }

      res.json({ mainRecipe, alternatives, generatedRecipe });
    } catch (err: any) {
      log(`Recommend from fridge error: ${err.message}`, "vision");
      res.status(500).json({ message: 'Error al generar recomendaciones.' });
    }
  });

  // ════════════════════════════════════════════
  // ADMIN LOGS
  // ════════════════════════════════════════════
  app.get("/api/admin/logs", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { getRecentLogs } = await import("./observability");
      const limit = Math.min(parseInt(req.query.limit as string) || 200, 500);
      const level = req.query.level as string | undefined;
      const logs = getRecentLogs(limit, level);
      res.json(logs);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener logs" });
    }
  });

  app.get("/api/admin/smtp/status", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { verifySmtpConnection } = await import('./email');
      const result = await verifySmtpConnection();
      res.json({
        configured: !!process.env.SMTP_HOST,
        host: process.env.SMTP_HOST || null,
        port: process.env.SMTP_PORT || null,
        user: process.env.SMTP_USER || null,
        from: process.env.SMTP_FROM || null,
        ...result,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.post("/api/admin/smtp/test", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { sendEmail } = await import('./email');
      const to = req.body.to || req.user!.email;
      const result = await sendEmail({
        to,
        subject: "Wizfood — Test de email SMTP",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #1a1d23; color: #e2e8f0; padding: 32px; border-radius: 16px;">
            <div style="text-align: center; margin-bottom: 24px;">
              <div style="display: inline-block; width: 48px; height: 48px; background: #4ade80; border-radius: 12px; line-height: 48px; font-size: 24px; font-weight: bold; color: white;">W</div>
            </div>
            <h2 style="text-align: center; color: #f1f5f9;">Email de prueba</h2>
            <p style="text-align: center; color: #94a3b8;">Si estás leyendo esto, la configuración SMTP funciona correctamente.</p>
            <p style="text-align: center; color: #475569; font-size: 12px; margin-top: 24px;">Wizfood — Tu nutrición, tu control.</p>
          </div>
        `,
      });
      res.json({ to, ...result });
    } catch (err: any) {
      res.status(500).json({ sent: false, error: err.message });
    }
  });

  // ════════════════════════════════════════════
  // ADMIN INGREDIENTS AUDIT
  // ════════════════════════════════════════════
  app.get("/api/admin/ingredients", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const allRecipes = await store.getAllRecipes();
      const ingredientMap = new Map<string, { name: string; normalizedName: string; count: number; recipes: { id: string; name: string; country: string | null }[]; countries: Set<string> }>();

      for (const recipe of allRecipes) {
        const ingredients = (recipe.ingredients as any[]) || [];
        for (const ing of ingredients) {
          const name = (ing.name || '').trim();
          if (!name) continue;
          const normalized = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

          if (!ingredientMap.has(normalized)) {
            ingredientMap.set(normalized, {
              name,
              normalizedName: normalized,
              count: 0,
              recipes: [],
              countries: new Set(),
            });
          }
          const entry = ingredientMap.get(normalized)!;
          entry.count++;
          if (!entry.recipes.some(r => r.id === recipe.id)) {
            entry.recipes.push({ id: recipe.id, name: recipe.name, country: recipe.country || null });
          }
          if (recipe.country) entry.countries.add(recipe.country);
        }
      }

      const result = Array.from(ingredientMap.values()).map(e => ({
        name: e.name,
        normalizedName: e.normalizedName,
        count: e.count,
        recipeCount: e.recipes.length,
        recipes: e.recipes,
        countries: Array.from(e.countries),
      }));

      result.sort((a, b) => b.recipeCount - a.recipeCount);
      res.json({ ingredients: result, totalRecipes: allRecipes.length });
    } catch (err: any) {
      log(`Admin ingredients audit error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al auditar ingredientes" });
    }
  });

  app.patch("/api/admin/ingredients/rename", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { oldName, newName } = req.body;
      if (!oldName || !newName || typeof oldName !== 'string' || typeof newName !== 'string') {
        return res.status(400).json({ message: "oldName y newName son requeridos" });
      }
      const trimmedNew = newName.trim();
      if (!trimmedNew) {
        return res.status(400).json({ message: "El nuevo nombre no puede estar vacío." });
      }
      const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const oldNormalized = norm(oldName);
      const newNormalized = norm(trimmedNew);
      if (oldNormalized === newNormalized) {
        return res.status(400).json({ message: "El nuevo nombre es igual al actual (sin diferencia significativa)." });
      }

      const allRecipes = await store.getAllRecipes();
      let updatedCount = 0;
      let mergedCount = 0;

      for (const recipe of allRecipes) {
        const ingredients = (recipe.ingredients as any[]) || [];
        if (!Array.isArray(ingredients) || ingredients.length === 0) continue;

        const hasOld = ingredients.some(ing => ing && typeof ing.name === 'string' && norm(ing.name) === oldNormalized);
        if (!hasOld) continue;

        const hasNew = ingredients.some(ing => ing && typeof ing.name === 'string' && norm(ing.name) === newNormalized);

        let updatedIngredients: any[];
        if (hasNew) {
          updatedIngredients = ingredients.filter(ing => {
            if (!ing || typeof ing.name !== 'string') return true;
            return norm(ing.name) !== oldNormalized;
          });
          mergedCount++;
        } else {
          updatedIngredients = ingredients.map(ing => {
            if (!ing || typeof ing.name !== 'string') return ing;
            if (norm(ing.name) === oldNormalized) {
              return { ...ing, name: trimmedNew };
            }
            return ing;
          });
        }

        await store.updateRecipeIngredients(recipe.id, updatedIngredients);
        updatedCount++;
      }

      const action = mergedCount > 0 ? 'merged' : 'renamed';
      log(`Admin ${action} ingredient "${oldName}" -> "${trimmedNew}" in ${updatedCount} recipes (${mergedCount} merged)`, "admin");
      res.json({ updated: updatedCount, merged: mergedCount, oldName, newName: trimmedNew });
    } catch (err: any) {
      log(`Admin rename ingredient error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al renombrar ingrediente: " + (err.message || "error desconocido") });
    }
  });

  // ════════════════════════════════════════════
  // MEAL PHOTO CHECK-IN
  // ════════════════════════════════════════════
  const mealPhotosDir = path.resolve(process.cwd(), 'public/uploads/meal-photos');
  if (!fs.existsSync(mealPhotosDir)) {
    fs.mkdirSync(mealPhotosDir, { recursive: true });
  }

  const mealPhotoUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, mealPhotosDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        const safeName = `meal_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
        cb(null, safeName);
      },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Formato no permitido. Usa JPEG, PNG o WebP.'));
      }
    },
  });

  const mealPhotoMemory = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.includes(file.mimetype)) cb(null, true);
      else cb(new Error('Formato no permitido. Usa JPEG, PNG o WebP.'));
    },
  });

  app.post("/api/meal-photos/analyze", authMiddleware, (req: AuthRequest, res) => {
    mealPhotoMemory.single('image')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'El archivo excede el límite de 5 MB.' });
        return res.status(400).json({ message: err.message || 'Error al subir imagen.' });
      }
      try {
        const file = (req as any).file;
        if (!file) return res.status(400).json({ message: 'No se recibió imagen.' });

        const imageBase64 = file.buffer.toString('base64');
        const analysis = await analyzeMealPhoto(imageBase64);
        if (!analysis) {
          return res.status(422).json({ message: 'No se pudo analizar la imagen. Intentá con otra foto.' });
        }

        let planMatch: any = null;
        try {
          const activePlan = await store.getActivePlanForUser(req.userId!);
          if (activePlan) {
            const latestVersion = activePlan.versions?.sort((a: any, b: any) => b.version - a.version)[0];
            if (latestVersion) {
              const todayDay = new Date().getDay() || 7;
              const todayMeals = (latestVersion.meals as any[]).filter((m: any) => m.day === todayDay);
              const matchingMeal = todayMeals.find((m: any) => {
                const mealSlot = (m.type || '').toLowerCase();
                return mealSlot === analysis.mealType || 
                  (analysis.mealType === 'snack' && mealSlot === 'merienda');
              });
              if (matchingMeal) {
                planMatch = {
                  planId: activePlan.id,
                  planDay: todayDay,
                  planMealType: matchingMeal.type,
                  recipeId: matchingMeal.recipeId,
                };
              }
            }
          }
        } catch {}

        log(`Meal photo analyzed for user ${req.userId}: ${analysis.mealType}, ~${analysis.estimatedCalories}kcal, confidence=${analysis.confidence}`, "meal-photo");
        res.json({ analysis, planMatch });
      } catch (err: any) {
        log(`Meal photo analyze error: ${err.message}`, "meal-photo");
        res.status(500).json({ message: 'Error al analizar la imagen.' });
      }
    });
  });

  app.post("/api/meal-photos", authMiddleware, (req: AuthRequest, res) => {
    mealPhotoUpload.single('image')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'El archivo excede el límite de 5 MB.' });
        return res.status(400).json({ message: err.message || 'Error al subir imagen.' });
      }
      try {
        const file = (req as any).file;
        if (!file) return res.status(400).json({ message: 'No se recibió imagen.' });

        const todayCount = await store.countPhotoMealLogsToday(req.userId!);
        if (todayCount >= 10) {
          return res.status(429).json({ message: 'Alcanzaste el máximo de 10 registros fotográficos por día.' });
        }

        const photoUrl = `/uploads/meal-photos/${file.filename}`;
        const body = req.body;

        const logEntry = await store.createPhotoMealLog({
          userId: req.userId!,
          photoUrl,
          mealType: body.mealType || 'almuerzo',
          mealTypeSource: body.mealTypeSource || 'manual',
          description: body.description || null,
          estimatedCalories: body.estimatedCalories ? parseInt(body.estimatedCalories) : null,
          calorieTier: body.calorieTier || null,
          estimatedProteinG: body.estimatedProteinG ? parseFloat(body.estimatedProteinG) : null,
          estimatedCarbsG: body.estimatedCarbsG ? parseFloat(body.estimatedCarbsG) : null,
          estimatedFatG: body.estimatedFatG ? parseFloat(body.estimatedFatG) : null,
          detectedItems: body.detectedItems ? JSON.parse(body.detectedItems) : [],
          inPlan: body.inPlan === 'true' || body.inPlan === true,
          planId: body.planId || null,
          planDay: body.planDay ? parseInt(body.planDay) : null,
          planMealType: body.planMealType || null,
          notes: body.notes || null,
          source: 'photo',
        });

        log(`Meal photo saved: ${logEntry.id} for user ${req.userId}, type=${logEntry.mealType}, inPlan=${logEntry.inPlan}`, "meal-photo");
        res.status(201).json(logEntry);
      } catch (err: any) {
        log(`Meal photo save error: ${err.message}`, "meal-photo");
        res.status(500).json({ message: 'Error al guardar registro de comida.' });
      }
    });
  });

  app.get("/api/meal-photos", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const logs = await store.getPhotoMealLogsByUser(req.userId!);
      res.json(logs);
    } catch (err: any) {
      res.status(500).json({ message: 'Error al obtener registros.' });
    }
  });

  app.delete("/api/meal-photos/:id", authMiddleware, async (req: AuthRequest, res) => {
    try {
      const deleted = await store.deletePhotoMealLog(req.params.id, req.userId!);
      if (!deleted) return res.status(404).json({ message: 'Registro no encontrado.' });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: 'Error al eliminar registro.' });
    }
  });

  app.get("/api/b2b/clients/:clientId/meal-photos", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { client } = await ensureClientAccess(req.params.clientId, req.userId!, false);
      if (!client) return res.status(404).json({ message: 'Cliente no encontrado.' });
      const logs = await store.getPhotoMealLogsByUser(req.params.clientId);
      res.json(logs);
    } catch (err: any) {
      res.status(500).json({ message: 'Error al obtener registros del cliente.' });
    }
  });

  // ════════════════════════════════════════════
  // ADMIN PANEL
  // ════════════════════════════════════════════
  app.get("/api/admin/recipes-library", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const allRecipes = await store.getAllRecipes();
      const allUsers = await store.getAllUsers();
      const userMap = new Map(allUsers.map((u: any) => [u.id, { name: u.name, email: u.email, role: u.role }]));

      const enriched = allRecipes.map(r => {
        const owner = r.createdBy ? userMap.get(r.createdBy) : null;
        const ownerNutritionist = r.ownerNutritionistId ? userMap.get(r.ownerNutritionistId) : null;
        return {
          ...r,
          ownerName: ownerNutritionist?.name || owner?.name || 'Sistema',
          ownerEmail: ownerNutritionist?.email || owner?.email || null,
          ownerRole: ownerNutritionist ? 'B2B' : (owner?.role || 'ADMIN'),
        };
      });

      res.json(enriched);
    } catch (err: any) {
      log(`Admin recipes library error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al obtener biblioteca de recetas" });
    }
  });

  app.get("/api/admin/nutritionists", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const status = req.query.status as "pending" | "approved" | undefined;
      const list = await store.listNutritionists(status);
      res.json(list);
    } catch (err: any) {
      log(`Admin list nutritionists error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al listar nutricionistas" });
    }
  });

  app.post("/api/admin/nutritionists/:id/approve", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const user = await store.adminVerifyNutritionist(req.params.id);
      if (!user) return res.status(404).json({ message: "Nutricionista no encontrado" });
      res.json({ id: user.id, email: user.email, name: user.name, adminVerified: user.adminVerified });
    } catch (err: any) {
      log(`Admin approve nutritionist error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al aprobar nutricionista" });
    }
  });

  app.post("/api/admin/nutritionists/:id/reject", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const user = await store.adminRejectNutritionist(req.params.id);
      if (!user) return res.status(404).json({ message: "Nutricionista no encontrado" });
      res.json({ id: user.id, email: user.email, name: user.name, adminVerified: user.adminVerified });
    } catch (err: any) {
      log(`Admin reject nutritionist error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al rechazar nutricionista" });
    }
  });

  app.get("/api/admin/reviews", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const list = await store.listPendingReviewPlans();
      res.json(list);
    } catch (err: any) {
      log(`Admin list reviews error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al listar revisiones" });
    }
  });

  app.get("/api/admin/reviews/:planId", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const plan = await store.getPlanById(req.params.planId);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      const client = await store.getUserById(plan.userId);
      res.json({ ...plan, clientName: client?.name ?? "", clientEmail: client?.email ?? "" });
    } catch (err: any) {
      log(`Admin get review error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al obtener plan" });
    }
  });

  app.post("/api/admin/reviews/:planId/approve", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const plan = await store.updatePlanStatus(req.params.planId, "APPROVED", req.userId!, undefined);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      const task = await store.getReviewTaskByPlanId(req.params.planId);
      if (task) await store.updateReviewTaskStatus(task.id, "DONE");
      res.json(plan);
    } catch (err: any) {
      log(`Admin approve plan error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al aprobar plan" });
    }
  });

  app.post("/api/admin/reviews/:planId/request-changes", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { comment } = req.body;
      if (!comment) return res.status(400).json({ message: "Se requiere un comentario" });
      const plan = await store.updatePlanStatus(req.params.planId, "REJECTED", req.userId!, comment);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      const task = await store.getReviewTaskByPlanId(req.params.planId);
      if (task) await store.updateReviewTaskStatus(task.id, "DONE");
      res.json(plan);
    } catch (err: any) {
      log(`Admin request changes error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al solicitar cambios" });
    }
  });

  app.get("/api/admin/config", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const hours = await store.getUnverifiedAccessHours();
      res.json({ unverifiedAccessHours: hours });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener configuración" });
    }
  });

  app.put("/api/admin/config", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { unverifiedAccessHours } = req.body;
      if (unverifiedAccessHours === undefined || typeof unverifiedAccessHours !== "number" || unverifiedAccessHours < 1) {
        return res.status(400).json({ message: "unverifiedAccessHours debe ser un número mayor a 0" });
      }
      await store.setConfigValue("unverifiedAccessHours", String(unverifiedAccessHours));
      res.json({ unverifiedAccessHours });
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar configuración" });
    }
  });

  app.get("/api/branding", async (_req, res) => {
    try {
      const logoUrl = await store.getConfigValue("wizfoodLogoUrl");
      res.json({ logoUrl: logoUrl || null });
    } catch {
      res.json({ logoUrl: null });
    }
  });

  app.get("/api/admin/branding", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const logoUrl = await store.getConfigValue("wizfoodLogoUrl");
      const updatedAt = await store.getConfigValue("wizfoodLogoUpdatedAt");
      res.json({ logoUrl: logoUrl || null, updatedAt: updatedAt || null });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener branding" });
    }
  });

  app.put("/api/admin/branding", authMiddleware, requireRole("ADMIN"), (req: AuthRequest, res) => {
    logoUpload.single('file')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'El archivo excede el límite de 256 KB.' });
        return res.status(400).json({ message: err.message || 'Error al subir logo.' });
      }
      if (!req.file) return res.status(400).json({ message: 'No se recibió ningún archivo.' });
      try {
        const raw = req.file.buffer.toString('utf-8');
        if (!raw.includes('<svg')) return res.status(400).json({ message: 'Archivo SVG inválido.' });
        const clean = sanitizeSvg(raw);
        const safeName = `wizfood_logo_${Date.now()}.svg`;
        const filePath = path.join(logosDir, safeName);
        const oldUrl = await store.getConfigValue("wizfoodLogoUrl");
        if (oldUrl) {
          const oldPath = path.join(process.cwd(), 'public', oldUrl);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }
        fs.writeFileSync(filePath, clean, 'utf-8');
        const url = `/uploads/logos/${safeName}`;
        await store.setConfigValue("wizfoodLogoUrl", url);
        await store.setConfigValue("wizfoodLogoUpdatedAt", new Date().toISOString());
        log(`Admin ${req.userId} updated global Wizfood logo`, "admin");
        res.json({ logoUrl: url });
      } catch (e: any) {
        log(`Branding upload error: ${e.message}`, "admin");
        res.status(500).json({ message: 'Error al procesar el logo.' });
      }
    });
  });

  app.post("/api/admin/branding/reset", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const oldUrl = await store.getConfigValue("wizfoodLogoUrl");
      if (oldUrl) {
        const oldPath = path.join(process.cwd(), 'public', oldUrl);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      await store.setConfigValue("wizfoodLogoUrl", "");
      await store.setConfigValue("wizfoodLogoUpdatedAt", new Date().toISOString());
      log(`Admin ${req.userId} reset global Wizfood logo to default`, "admin");
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: "Error al restaurar logo" });
    }
  });

  // ════════════════════════════════════════════
  // ADMIN: ORGANIC REGISTRATIONS
  // ════════════════════════════════════════════
  app.get("/api/admin/pending-acceptances", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const pending = await store.getPendingAdminAcceptanceUsers();
      res.json(pending.map(u => ({
        id: u.id, email: u.email, name: u.name,
        createdAt: u.createdAt, coachId: u.coachId,
        staffVerified: u.staffVerified,
      })));
    } catch (err: any) {
      log(`Admin pending acceptances error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al listar altas pendientes" });
    }
  });

  app.post("/api/admin/pending-acceptances/:userId/approve", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { nutritionistId } = req.body;
      const updated = await store.approveAdminAcceptance(req.params.userId, nutritionistId || undefined);
      if (!updated) return res.status(404).json({ message: "Usuario no encontrado" });
      log(`Admin approved organic registration: ${updated.email}, coach: ${nutritionistId || 'none'}`, "admin");
      res.json({ message: "Alta aprobada", user: { id: updated.id, email: updated.email, name: updated.name, coachId: updated.coachId } });
    } catch (err: any) {
      log(`Admin approve acceptance error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al aprobar alta" });
    }
  });

  app.post("/api/admin/pending-acceptances/:userId/reject", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.params.userId);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      await store.updateUser(user.id, { pendingAdminAcceptance: false, adminVerified: false });
      log(`Admin rejected organic registration: ${user.email}`, "admin");
      res.json({ message: "Alta rechazada" });
    } catch (err: any) {
      log(`Admin reject acceptance error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al rechazar alta" });
    }
  });

  app.post("/api/admin/repair-plans", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const result = await store.repairMultipleActivePlans();
      log(`Admin repair: ${result.usersFixed} user(s) fixed, ${result.plansDeactivated} plan(s) deactivated`, "admin");
      res.json(result);
    } catch (err: any) {
      log(`Admin repair error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al reparar planes" });
    }
  });

  app.get("/api/admin/clients/search", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const q = (req.query.q as string || "").trim();
      let clients: any[];
      if (q.length > 0) {
        clients = await store.searchClients(q);
      } else {
        const allB2C = await store.searchClients("");
        clients = allB2C;
      }
      const accessHours = await store.getUnverifiedAccessHours();
      const now = new Date();
      const result = await Promise.all(clients.map(async (c) => {
        const deadline = c.createdAt ? new Date(c.createdAt.getTime() + accessHours * 3600000) : null;
        const hoursRemaining = deadline ? Math.max(0, (deadline.getTime() - now.getTime()) / 3600000) : null;
        let coachName: string | null = null;
        if (c.coachId) {
          const coach = await store.getUserById(c.coachId);
          coachName = coach ? coach.name : null;
        }
        return {
          id: c.id, email: c.email, name: c.name, role: c.role,
          staffVerified: c.staffVerified,
          coachId: c.coachId,
          coachName,
          createdAt: c.createdAt,
          hoursRemaining: hoursRemaining !== null ? Math.round(hoursRemaining * 10) / 10 : null,
          expired: hoursRemaining !== null && hoursRemaining <= 0 && !c.staffVerified,
          disabled: c.disabled || false,
          disabledReason: c.disabledReason || null,
        };
      }));
      res.json(result);
    } catch (err: any) {
      log(`Admin search clients error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al buscar clientes" });
    }
  });

  app.get("/api/admin/b2b-list", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const list = await store.listVerifiedB2BUsers();
      res.json(list.map(u => ({ id: u.id, name: u.name, email: u.email })));
    } catch (err: any) {
      log(`Admin list B2B error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error" });
    }
  });

  app.patch("/api/admin/clients/:id/assign", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { coachId } = req.body;
      const client = await store.getUserById(req.params.id);
      if (!client || client.role !== "B2C") return res.status(404).json({ message: "Cliente no encontrado" });
      if (coachId) {
        const coach = await store.getUserById(coachId);
        if (!coach || coach.role !== "B2B") return res.status(400).json({ message: "Nutricionista no válido" });
      }
      const updated = await store.reassignClient(client.id, coachId || null as any);
      log(`Admin assigned client ${client.email} to coach ${coachId || 'none'}`, "admin");
      res.json(updated);
    } catch (err: any) {
      log(`Admin assign client error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al asignar nutricionista" });
    }
  });

  app.post("/api/admin/clients/:id/verify", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const client = await store.getUserById(req.params.id);
      if (!client || client.role !== "B2C") return res.status(404).json({ message: "Cliente no encontrado" });
      const updated = await store.verifyUser(client.id, req.userId!);
      log(`Admin verified client ${client.email}`, "admin");
      res.json(updated);
    } catch (err: any) {
      log(`Admin verify client error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al verificar cliente" });
    }
  });

  app.post("/api/admin/clients/:id/revoke", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const client = await store.getUserById(req.params.id);
      if (!client || client.role !== "B2C") return res.status(404).json({ message: "Cliente no encontrado" });
      const updated = await store.revokeStaffVerification(client.id);
      log(`Admin revoked verification for client ${client.email}`, "admin");
      res.json(updated);
    } catch (err: any) {
      log(`Admin revoke client error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al revocar verificación" });
    }
  });

  app.post("/api/admin/users/:id/reset-password", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { password } = req.body;
      if (!password || password.length < 6) {
        return res.status(400).json({ message: "La contraseña debe tener al menos 6 caracteres" });
      }
      const user = await store.getUserById(req.params.id);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      await store.updateUser(user.id, { password: hashPassword(password) });
      await store.invalidateAllUserResetTokens(user.id);
      const adminUser = await store.getUserById(req.userId!);
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      log(`[PASSWORD_CHANGE] target=${user.email} by=${adminUser?.email || req.userId} ip=${ip}`, "admin");
      res.json({ message: "Contraseña actualizada", email: user.email });
    } catch (err: any) {
      log(`Admin reset password error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al resetear contraseña" });
    }
  });

  // ─── DISABLE / ENABLE USER (ADMIN) ───
  app.post("/api/admin/users/:id/disable", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { reason } = req.body || {};
      const user = await store.getUserById(req.params.id);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      if (user.role === "ADMIN") return res.status(400).json({ message: "No se puede deshabilitar un administrador" });
      const updated = await store.disableUser(user.id, reason);
      log(`Admin disabled user ${user.email}, reason: ${reason || "none"}`, "admin");
      res.json(updated);
    } catch (err: any) {
      log(`Admin disable user error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al deshabilitar usuario" });
    }
  });

  app.post("/api/admin/users/:id/enable", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const user = await store.getUserById(req.params.id);
      if (!user) return res.status(404).json({ message: "Usuario no encontrado" });
      const updated = await store.enableUser(user.id);
      log(`Admin enabled user ${user.email}`, "admin");
      res.json(updated);
    } catch (err: any) {
      log(`Admin enable user error: ${err.message}`, "admin");
      res.status(500).json({ message: "Error al habilitar usuario" });
    }
  });

  // ─── DISABLE / ENABLE USER (B2B - own clients only) ───
  app.post("/api/b2b/clients/:clientId/disable", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { reason } = req.body || {};
      const client = await store.getUserById(req.params.clientId);
      if (!client || client.role !== "B2C" || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const updated = await store.disableUser(client.id, reason);
      log(`B2B ${req.userId} disabled client ${client.email}`, "b2b");
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Error al deshabilitar cliente" });
    }
  });

  app.post("/api/b2b/clients/:clientId/enable", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const client = await store.getUserById(req.params.clientId);
      if (!client || client.role !== "B2C" || client.coachId !== req.userId) {
        return res.status(404).json({ message: "Cliente no encontrado" });
      }
      const updated = await store.enableUser(client.id);
      log(`B2B ${req.userId} enabled client ${client.email}`, "b2b");
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Error al habilitar cliente" });
    }
  });

  // ─── ACCESS REPORTS ───
  app.get("/api/b2b/access-report", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const report = await store.getAccessReportForCoach(req.userId!);
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener reporte de accesos" });
    }
  });

  app.get("/api/admin/access-report", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const report = await store.getAccessReportForAdmin();
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener reporte de accesos" });
    }
  });

  // ─── FEATURE FLAGS (ADMIN) ───
  app.get("/api/admin/feature-flags/:nutritionistId", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const flags = await store.getFeatureFlags(req.params.nutritionistId);
      res.json(flags || null);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener feature flags" });
    }
  });

  app.put("/api/admin/feature-flags/:nutritionistId", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const flags = await store.upsertFeatureFlags(req.params.nutritionistId, req.body);
      log(`Admin updated feature flags for nutritionist ${req.params.nutritionistId}`, "admin");
      res.json(flags);
    } catch (err: any) {
      res.status(500).json({ message: "Error al actualizar feature flags" });
    }
  });

  app.post("/api/admin/feature-flags/:nutritionistId/preset", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { preset } = req.body;
      if (!preset || !FEATURE_FLAG_PRESET_KEYS.includes(preset)) {
        return res.status(400).json({ message: "Preset inválido" });
      }
      const flags = await store.applyFeatureFlagPreset(req.params.nutritionistId, preset as FeatureFlagPreset);
      log(`Admin applied preset ${preset} for nutritionist ${req.params.nutritionistId}`, "admin");
      res.json(flags);
    } catch (err: any) {
      res.status(500).json({ message: "Error al aplicar preset" });
    }
  });

  // ─── FEATURE FLAGS (B2B reads own) ───
  app.get("/api/b2b/my-feature-flags", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const flags = await store.getFeatureFlags(req.userId!);
      res.json(flags || null);
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener feature flags" });
    }
  });

  // ─── RECIPE ACTIVE TOGGLE (ADMIN) ───
  app.post("/api/admin/recipes/:id/toggle-active", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const { active } = req.body;
      if (typeof active !== "boolean") return res.status(400).json({ message: "active debe ser boolean" });
      const recipe = await store.toggleRecipeActive(req.params.id, active);
      if (!recipe) return res.status(404).json({ message: "Receta no encontrada" });
      log(`Admin toggled recipe ${recipe.name} active=${active}`, "admin");
      res.json(recipe);
    } catch (err: any) {
      res.status(500).json({ message: "Error al cambiar estado de receta" });
    }
  });

  // ─── RECIPE ACTIVE TOGGLE (B2B - own recipes) ───
  app.post("/api/b2b/recipes/:id/toggle-active", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { active } = req.body;
      if (typeof active !== "boolean") return res.status(400).json({ message: "active debe ser boolean" });
      const allRecipes = await store.getAllRecipes();
      const recipe = allRecipes.find(r => r.id === req.params.id);
      if (!recipe || recipe.ownerNutritionistId !== req.userId) {
        return res.status(404).json({ message: "Receta no encontrada o no eres el dueño" });
      }
      const updated = await store.toggleRecipeActive(req.params.id, active);
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ message: "Error al cambiar estado de receta" });
    }
  });

  // ─── PLAN RECOMMENDATIONS ───
  app.put("/api/plans/:id/recommendations", authMiddleware, requireRole("B2B"), async (req: AuthRequest, res) => {
    try {
      const { recommendations } = req.body;
      const plan = await store.updatePlanRecommendations(req.params.id, recommendations || null);
      if (!plan) return res.status(404).json({ message: "Plan no encontrado" });
      res.json(plan);
    } catch (err: any) {
      res.status(500).json({ message: "Error al guardar recomendaciones" });
    }
  });

  // ─── LIMITS USAGE (ADMIN view) ───
  app.get("/api/admin/usage/:nutritionistId", authMiddleware, requireRole("ADMIN"), async (req: AuthRequest, res) => {
    try {
      const nId = req.params.nutritionistId;
      const [clients, recipes, templates, plansWeek] = await Promise.all([
        store.countActiveClientsByCoach(nId),
        store.countRecipesByNutritionist(nId),
        store.countTemplatesByCoach(nId),
        store.countPlansThisWeekByCoach(nId),
      ]);
      res.json({ clients, recipes, templates, plansWeek });
    } catch (err: any) {
      res.status(500).json({ message: "Error al obtener uso" });
    }
  });

  return httpServer;
}

// ════════════════════════════════════════════
// GAMIFICATION EVALUATION ENGINE
// ════════════════════════════════════════════
async function evaluateUserChallenges(userId: string): Promise<any[]> {
  const assignments = await store.getAssignmentsForUser(userId);
  const active = assignments.filter(a => a.status === "active");
  const results: any[] = [];

  for (const assignment of active) {
    if (!assignment.challenge || !assignment.rules) continue;
    const now = new Date();
    const expired = assignment.endsAt && now > new Date(assignment.endsAt);

    let allPassed = true;
    let anyPartial = false;
    const ruleResults: any[] = [];

    for (const rule of assignment.rules) {
      const result = await evaluateRule(userId, rule, assignment);
      ruleResults.push(result);
      if (!result.passed) allPassed = false;
      if (result.partial) anyPartial = true;
    }

    let newStatus = assignment.status;
    if (allPassed && assignment.rules.length > 0) {
      newStatus = "completed";
      const { XP_ACTIONS } = await import("@shared/schema");
      const xpReward = assignment.challenge.xpReward || 0;
      if (xpReward > 0) await store.addXp(userId, xpReward);
      await store.updateAssignment(assignment.id, { status: "completed", completedAt: new Date(), progressJson: { ruleResults } });
    } else if (expired) {
      newStatus = "failed";
      await store.updateAssignment(assignment.id, { status: "failed", progressJson: { ruleResults } });
    } else {
      await store.updateAssignment(assignment.id, { progressJson: { ruleResults, anyPartial } });
    }

    results.push({
      assignmentId: assignment.id,
      challengeName: assignment.challenge.name,
      status: newStatus,
      ruleResults,
      anyPartial,
    });
  }

  return results;
}

async function evaluateRule(userId: string, rule: any, assignment: any): Promise<{ ruleType: string; passed: boolean; current: number; target: number; partial: boolean; message: string }> {
  const ruleType = rule.ruleType as string;
  const target = rule.value;
  const operator = rule.operator || ">=";
  let current = 0;
  let partial = false;
  let message = "";

  try {
    const allTracking = await store.getAllMealTrackingForUser(userId);
    const activePlan = await store.getActivePlanForUser(userId);

    switch (ruleType) {
      case "adherence_pct": {
        if (!activePlan) { partial = true; message = "Sin plan activo"; break; }
        const plan = await store.getPlanById(activePlan.id);
        const versions = plan ? await store.getPlanVersions(activePlan.id) : [];
        const latestVersion = versions.sort((a, b) => (b.version || 0) - (a.version || 0))[0];
        const totalMeals = latestVersion?.meals?.length || 0;
        const tracking = await store.getMealTrackingForPlan(activePlan.id, userId);
        const completed = tracking.filter(t => t.completed).length;
        current = totalMeals > 0 ? Math.round((completed / totalMeals) * 100) : 0;
        break;
      }
      case "meals_completed": {
        current = allTracking.filter(t => t.completed).length;
        break;
      }
      case "max_substitutions": {
        if (!activePlan) { partial = true; message = "Sin plan activo"; break; }
        const versions = await store.getPlanVersions(activePlan.id);
        current = Math.max(0, versions.length - 1);
        break;
      }
      case "max_dislikes": {
        current = allTracking.filter(t => t.feedback === "dislike").length;
        break;
      }
      case "checkins_completed": {
        const checkIns = await store.getCheckInsByUser(userId);
        current = checkIns.length;
        break;
      }
      case "macros_within_pct": {
        partial = true;
        message = "Progreso parcial (requiere datos diarios)";
        const profile = await store.getProfileByUserId(userId);
        if (!profile || !profile.calorieTargetKcal) { message = "Sin objetivo calórico configurado"; break; }
        if (!activePlan) { message = "Sin plan activo"; break; }
        const tracking2 = await store.getMealTrackingForPlan(activePlan.id, userId);
        const completedTracking = tracking2.filter(t => t.completed);
        if (completedTracking.length >= 3) { partial = false; message = ""; current = 100; }
        break;
      }
      case "shopping_list_pct": {
        if (!activePlan) { partial = true; message = "Sin plan activo"; break; }
        const items = await store.getShoppingListChecked(activePlan.id, userId);
        if (items.length === 0) { partial = true; message = "Sin datos de lista"; break; }
        current = Math.round((items.filter(i => i.checked).length / Math.max(items.length, 1)) * 100);
        break;
      }
      case "max_away_events": {
        const awayEvents = await store.getAwayEventsByUser(userId);
        current = awayEvents.length;
        break;
      }
      default:
        partial = true;
        message = "Tipo de regla desconocido";
    }
  } catch (err: any) {
    partial = true;
    message = "Error al evaluar";
  }

  const isMaxRule = operator === "<=" || ruleType.startsWith("max_");
  const passed = isMaxRule ? current <= target : current >= target;

  return { ruleType, passed, current, target, partial, message };
}

async function checkAndGrantAchievements(userId: string): Promise<any[]> {
  const allAch = await store.getAllAchievements();
  const userAch = await store.getUserAchievementsList(userId);
  const unlockedKeys = new Set(userAch.map(u => u.achievement?.key));
  const granted: any[] = [];

  const allTracking = await store.getAllMealTrackingForUser(userId);
  const completedMeals = allTracking.filter(t => t.completed).length;
  const settings = await store.getUserSettings(userId);
  const streak = settings?.currentStreak || 0;
  const checkIns = await store.getCheckInsByUser(userId);
  const plans = await store.getPlansByUser(userId);
  const feedbackGiven = allTracking.filter(t => t.feedback).length;
  const substitutions = allTracking.length > 0 ? 1 : 0;

  const conditions: Record<string, boolean> = {
    streak_7: streak >= 7,
    streak_30: streak >= 30,
    meals_100: completedMeals >= 100,
    meals_500: completedMeals >= 500,
    first_substitution: substitutions >= 1,
    first_checkin: checkIns.length >= 1,
    checkins_10: checkIns.length >= 10,
    first_plan: plans.length >= 1,
    level_5: (settings?.level || 1) >= 5,
    level_10: (settings?.level || 1) >= 10,
    challenge_first: false,
    rare_free_week: false,
    macros_consistent_5: false,
    water_champion: false,
    profile_complete: false,
  };

  const profile = await store.getProfileByUserId(userId);
  if (profile && profile.age && profile.weight && profile.height && profile.goal && profile.country) {
    conditions.profile_complete = true;
  }

  const assignments = await store.getAssignmentsForUser(userId);
  if (assignments.some(a => a.status === "completed")) {
    conditions.challenge_first = true;
  }

  for (const ach of allAch) {
    if (unlockedKeys.has(ach.key)) continue;
    if (conditions[ach.key]) {
      await store.grantAchievement(userId, ach.id);
      if (ach.xpReward && ach.xpReward > 0) {
        await store.addXp(userId, ach.xpReward);
      }
      granted.push(ach);
    }
  }

  return granted;
}

// ════════════════════════════════════════════
// TEXT PLAN PARSER
// ════════════════════════════════════════════
interface ParsedMeal { type: string; recipeName: string; }
interface ParsedDay { dayNumber: number; meals: ParsedMeal[]; }

function parseTextPlan(text: string): { days: ParsedDay[]; warnings: string[] } {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const days: ParsedDay[] = [];
  const warnings: string[] = [];
  let currentDay: ParsedDay | null = null;
  let currentMealType: string | null = null;

  const dayPattern = /^(?:d[ií]a|day|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s*(\d+)?/i;
  const weekdayMap: Record<string, number> = {
    lunes: 1, martes: 2, miercoles: 3, miércoles: 3, jueves: 4,
    viernes: 5, sabado: 6, sábado: 6, domingo: 7,
  };

  const mealTypeMap: Record<string, string> = {
    desayuno: "Desayuno", breakfast: "Desayuno",
    almuerzo: "Almuerzo", lunch: "Almuerzo", comida: "Almuerzo",
    merienda: "Merienda", snack: "Merienda",
    colacion: "Merienda", colación: "Merienda",
    cena: "Cena", dinner: "Cena",
    "snack am": "Merienda", "snack pm": "Merienda",
    "media mañana": "Merienda", "media manana": "Merienda",
    "media tarde": "Merienda",
  };

  const mealPattern = /^[-–—•*]?\s*(?:comida\s+\d+\s*[:.-]?\s*)?(\w[\w\s]*?)\s*[:.-]\s*(.+)$/i;
  const mealLabelOnly = /^[-–—•*]?\s*(desayuno|almuerzo|comida|merienda|snack|colaci[oó]n|cena|breakfast|lunch|dinner|snack\s*am|snack\s*pm|media\s*ma[nñ]ana|media\s*tarde)\s*[:.-]?\s*$/i;
  const mealWithColon = /^[-–—•*]?\s*(desayuno|almuerzo|comida|merienda|snack|colaci[oó]n|cena|breakfast|lunch|dinner|snack\s*am|snack\s*pm|media\s*ma[nñ]ana|media\s*tarde)\s*[:.-]\s*(.+)$/i;

  for (const line of lines) {
    const dayMatch = line.match(dayPattern);
    if (dayMatch) {
      const word = line.split(/\s+/)[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let dayNum = dayMatch[1] ? parseInt(dayMatch[1]) : weekdayMap[word] || null;
      if (!dayNum) dayNum = days.length + 1;
      currentDay = { dayNumber: dayNum, meals: [] };
      days.push(currentDay);
      currentMealType = null;

      const restOfLine = line.replace(dayPattern, '').replace(/^[\s:.-]+/, '').trim();
      if (restOfLine) {
        const mealMatch = restOfLine.match(mealWithColon);
        if (mealMatch) {
          const mType = mealTypeMap[mealMatch[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")] || mealMatch[1];
          currentMealType = mType;
          if (mealMatch[2]?.trim()) {
            currentDay.meals.push({ type: mType, recipeName: mealMatch[2].trim() });
          }
        }
      }
      continue;
    }

    const mealLabelOnlyMatch = line.match(mealLabelOnly);
    if (mealLabelOnlyMatch) {
      const key = mealLabelOnlyMatch[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      currentMealType = mealTypeMap[key] || mealLabelOnlyMatch[1];
      continue;
    }

    const mealInlineMatch = line.match(mealWithColon);
    if (mealInlineMatch && currentDay) {
      const key = mealInlineMatch[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const mType = mealTypeMap[key] || mealInlineMatch[1];
      currentMealType = mType;
      const recipeName = mealInlineMatch[2].trim();
      if (recipeName) {
        currentDay.meals.push({ type: mType, recipeName });
      }
      continue;
    }

    if (currentDay && currentMealType) {
      const cleaned = line.replace(/^[-–—•*]\s*/, '').trim();
      if (cleaned && cleaned.length > 2) {
        currentDay.meals.push({ type: currentMealType, recipeName: cleaned });
      }
      continue;
    }

    if (currentDay && !currentMealType) {
      const cleaned = line.replace(/^[-–—•*]\s*/, '').trim();
      if (cleaned && cleaned.length > 2) {
        const parts = cleaned.match(mealPattern);
        if (parts) {
          const key = parts[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          const mType = mealTypeMap[key] || parts[1];
          currentDay.meals.push({ type: mType, recipeName: parts[2].trim() });
        } else {
          warnings.push(`Línea sin tipo de comida detectado: "${cleaned}"`);
        }
      }
    }
  }

  if (days.length === 0 && lines.length > 0) {
    warnings.push("No se detectaron días. Asegurate de usar 'Día 1', 'Día 2', etc.");
  }

  return { days, warnings };
}

function findRecipeMatches(query: string, recipes: any[]): Array<{ recipe: any; score: number }> {
  const q = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const qWords = q.split(/\s+/).filter(w => w.length > 2);

  const scored: Array<{ recipe: any; score: number }> = [];

  for (const r of recipes) {
    const name = r.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    if (name === q) {
      scored.push({ recipe: r, score: 100 });
      continue;
    }

    if (name.includes(q) || q.includes(name)) {
      scored.push({ recipe: r, score: 80 });
      continue;
    }

    let wordMatches = 0;
    for (const word of qWords) {
      if (name.includes(word)) wordMatches++;
    }
    if (qWords.length > 0 && wordMatches > 0) {
      const score = Math.round((wordMatches / qWords.length) * 60);
      if (score >= 20) scored.push({ recipe: r, score });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 5);
}
