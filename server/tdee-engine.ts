import type { Profile } from "@shared/schema";

export interface TargetInputs {
  sex: string;
  age: number;
  height: number;
  weight: number;
  activityLevel: string;
  goal: string;
  bmrMeasured?: number | null;
  leanMassKg?: number | null;
  bodyFatPercent?: number | null;
}

export interface TargetResult {
  bmr: number;
  tdee: number;
  targetKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  kcalTolerancePct: number;
  proteinTolerancePct: number;
  carbTolerancePct: number;
  fatTolerancePct: number;
}

const ACTIVITY_FACTORS: Record<string, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.35,
  MODERATE: 1.55,
  VERY_ACTIVE: 1.75,
  ACTIVE: 1.75,
  HIGH: 1.75,
};

const GOAL_MULTIPLIERS: Record<string, number> = {
  LOSE_WEIGHT: 0.85,
  fat_loss: 0.85,
  MAINTAIN: 1.0,
  maintenance: 1.0,
  GAIN_MUSCLE: 1.08,
  muscle_gain: 1.08,
  recomposition: 0.92,
};

function isDeficitGoal(goal: string): boolean {
  return ["LOSE_WEIGHT", "fat_loss", "recomposition"].includes(goal);
}

function deriveLeanMass(input: TargetInputs): number | null {
  const w = Number(input.weight);
  if (input.leanMassKg && Number(input.leanMassKg) > 0) {
    return Number(input.leanMassKg);
  }
  if (input.bodyFatPercent != null && Number(input.bodyFatPercent) > 0 && Number(input.bodyFatPercent) < 100) {
    return Math.round(w * (1 - Number(input.bodyFatPercent) / 100) * 10) / 10;
  }
  return null;
}

export function calculateTargets(input: TargetInputs): TargetResult {
  const { sex, age, height, weight, activityLevel, goal } = input;
  const w = Number(weight);
  const h = Number(height);
  const a = Number(age);

  let bmr: number;
  if (input.bmrMeasured && Number(input.bmrMeasured) > 0) {
    bmr = Number(input.bmrMeasured);
  } else {
    if (sex === "M") {
      bmr = Math.round(10 * w + 6.25 * h - 5 * a + 5);
    } else {
      bmr = Math.round(10 * w + 6.25 * h - 5 * a - 161);
    }
  }

  const activityFactor = ACTIVITY_FACTORS[activityLevel] ?? 1.55;
  const tdee = Math.round(bmr * activityFactor);

  const goalMultiplier = GOAL_MULTIPLIERS[goal] ?? 1.0;
  const targetKcal = Math.round(tdee * goalMultiplier);

  const leanMass = deriveLeanMass(input);
  const hasLeanMass = leanMass != null && leanMass > 0;

  let proteinGPerKg: number;
  if (isDeficitGoal(goal)) {
    proteinGPerKg = hasLeanMass ? 2.2 : 2.0;
  } else {
    proteinGPerKg = 1.8;
  }

  const referenceWeight = hasLeanMass && isDeficitGoal(goal) ? leanMass! : w;
  let proteinG = Math.round(proteinGPerKg * referenceWeight);

  const fatGMin = Math.round(0.7 * w);

  const proteinKcal = proteinG * 4;
  let fatG = fatGMin;
  let fatKcal = fatG * 9;
  let remainingKcal = targetKcal - proteinKcal - fatKcal;

  if (remainingKcal < 0) {
    const availableForFat = targetKcal - proteinKcal;
    if (availableForFat >= fatGMin * 9) {
      fatG = Math.floor(availableForFat / 9);
      fatKcal = fatG * 9;
      remainingKcal = targetKcal - proteinKcal - fatKcal;
    } else {
      fatG = fatGMin;
      fatKcal = fatG * 9;
      const maxProteinKcal = targetKcal - fatKcal;
      if (maxProteinKcal > 0) {
        proteinG = Math.floor(maxProteinKcal / 4);
      }
      remainingKcal = 0;
    }
  }

  const carbsG = Math.max(0, Math.round(remainingKcal / 4));

  return {
    bmr,
    tdee,
    targetKcal,
    proteinG,
    carbsG,
    fatG,
    kcalTolerancePct: 7,
    proteinTolerancePct: 10,
    carbTolerancePct: 15,
    fatTolerancePct: 15,
  };
}

export interface MealSlotTargets {
  type: string;
  prescribedKcal: number;
  prescribedProteinG: number;
  prescribedCarbsG: number;
  prescribedFatG: number;
}

const DEFAULT_DISTRIBUTIONS: Record<number, Record<string, number>> = {
  3: { Desayuno: 0.30, Almuerzo: 0.40, Cena: 0.30 },
  4: { Desayuno: 0.25, Almuerzo: 0.35, Merienda: 0.15, Cena: 0.25 },
  5: { Desayuno: 0.20, Almuerzo: 0.30, Merienda: 0.10, "Merienda 2": 0.10, Cena: 0.30 },
};

export function distributeMealTargets(
  targets: TargetResult,
  mealsPerDay: number,
  customDistribution?: Record<string, number>
): MealSlotTargets[] {
  const dist = customDistribution ?? DEFAULT_DISTRIBUTIONS[mealsPerDay];

  if (!dist) {
    const pct = 1 / mealsPerDay;
    const slots: MealSlotTargets[] = [];
    const slotNames = ["Desayuno", "Almuerzo", "Cena", "Merienda", "Merienda 2", "Merienda 3"];
    let kcalUsed = 0, pUsed = 0, cUsed = 0, fUsed = 0;
    for (let i = 0; i < mealsPerDay; i++) {
      const isLast = i === mealsPerDay - 1;
      const kcal = isLast ? targets.targetKcal - kcalUsed : Math.round(targets.targetKcal * pct);
      const p = isLast ? targets.proteinG - pUsed : Math.round(targets.proteinG * pct);
      const c = isLast ? targets.carbsG - cUsed : Math.round(targets.carbsG * pct);
      const f = isLast ? targets.fatG - fUsed : Math.round(targets.fatG * pct);
      kcalUsed += kcal; pUsed += p; cUsed += c; fUsed += f;
      slots.push({
        type: slotNames[i] || `Comida ${i + 1}`,
        prescribedKcal: kcal, prescribedProteinG: p, prescribedCarbsG: c, prescribedFatG: f,
      });
    }
    return slots;
  }

  const entries = Object.entries(dist);
  const slots: MealSlotTargets[] = [];
  let kcalUsed = 0, pUsed = 0, cUsed = 0, fUsed = 0;

  for (let i = 0; i < entries.length; i++) {
    const [type, pct] = entries[i];
    const isLast = i === entries.length - 1;
    const kcal = isLast ? targets.targetKcal - kcalUsed : Math.round(targets.targetKcal * pct);
    const p = isLast ? targets.proteinG - pUsed : Math.round(targets.proteinG * pct);
    const c = isLast ? targets.carbsG - cUsed : Math.round(targets.carbsG * pct);
    const f = isLast ? targets.fatG - fUsed : Math.round(targets.fatG * pct);
    kcalUsed += kcal; pUsed += p; cUsed += c; fUsed += f;
    slots.push({ type, prescribedKcal: kcal, prescribedProteinG: p, prescribedCarbsG: c, prescribedFatG: f });
  }

  return slots;
}

export function profileToTargetInputs(profile: any): TargetInputs | null {
  const w = Number(profile?.weight);
  if (!w || w <= 0) return null;

  const hasMeasuredBmr = profile?.bmrMeasured && Number(profile.bmrMeasured) > 0;
  if (!hasMeasuredBmr) {
    if (!profile?.sex || !profile?.age || !profile?.height) return null;
  }

  return {
    sex: profile.sex || "M",
    age: Number(profile.age) || 30,
    height: Number(profile.height) || 170,
    weight: w,
    activityLevel: profile.activityLevel || "MODERATE",
    goal: profile.goal || "MAINTAIN",
    bmrMeasured: profile.bmrMeasured ?? null,
    leanMassKg: profile.leanMassKg ?? null,
    bodyFatPercent: profile.bodyFatPercent ?? null,
  };
}
