import type { WeeklyCheckin } from "@shared/schema";

export interface AdjustmentRecommendation {
  action: "reduce_kcal" | "redistribute" | "simplify" | "none";
  deltaKcal: number;
  reason: string;
  details: string;
}

const KCAL_REDUCTION_STEP = 150;

export function evaluateAutoAdjust(
  checkins: WeeklyCheckin[],
  currentTargetKcal: number,
  goal: string
): AdjustmentRecommendation {
  if (checkins.length === 0) {
    return { action: "none", deltaKcal: 0, reason: "Sin datos", details: "No hay check-ins semanales registrados." };
  }

  const latest = checkins[0];
  const adherence = (latest.adherencePct ?? 0) / 100;
  const hunger = latest.hunger ?? 3;
  const energy = latest.energy ?? 3;

  if (adherence < 0.60) {
    return {
      action: "simplify",
      deltaKcal: 0,
      reason: "Adherencia baja",
      details: `Adherencia ${Math.round(adherence * 100)}% — no se ajustan calorías. Se recomienda simplificar el plan (menos variedad) y reforzar hábitos.`,
    };
  }

  if (hunger >= 4 && energy <= 2) {
    return {
      action: "redistribute",
      deltaKcal: 0,
      reason: "Hambre alta + energía baja",
      details: `Hambre ${hunger}/5, energía ${energy}/5 — no se bajan calorías. Se recomienda redistribuir macros: aumentar carbohidratos alrededor del entrenamiento o subir grasas mínimas.`,
    };
  }

  const isFatLoss = ["LOSE_WEIGHT", "fat_loss", "recomposition"].includes(goal);
  if (isFatLoss && adherence >= 0.80 && checkins.length >= 2) {
    const prev = checkins[1];
    const latestWeight = latest.weightAvg;
    const prevWeight = prev.weightAvg;

    if (latestWeight != null && prevWeight != null && latestWeight >= prevWeight) {
      const newTarget = currentTargetKcal - KCAL_REDUCTION_STEP;
      return {
        action: "reduce_kcal",
        deltaKcal: -KCAL_REDUCTION_STEP,
        reason: "Estancamiento de peso",
        details: `Adherencia ${Math.round(adherence * 100)}% con peso estable (${prevWeight}→${latestWeight} kg) por 2+ semanas. Se reducen ${KCAL_REDUCTION_STEP} kcal (${currentTargetKcal}→${newTarget}).`,
      };
    }
  }

  return {
    action: "none",
    deltaKcal: 0,
    reason: "Sin cambios necesarios",
    details: `Adherencia ${Math.round(adherence * 100)}%, hambre ${hunger}/5, energía ${energy}/5. Todo en rango aceptable.`,
  };
}
