import { openai } from "./replit_integrations/image/client";

export interface MealAnalysis {
  mealType: "desayuno" | "almuerzo" | "merienda" | "cena" | "snack";
  description: string;
  detectedItems: string[];
  estimatedCalories: number;
  calorieTier: "bajo" | "medio" | "alto";
  estimatedProteinG: number;
  estimatedCarbsG: number;
  estimatedFatG: number;
  confidence: number;
}

export async function analyzeMealPhoto(imageBase64: string): Promise<MealAnalysis | null> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
                detail: "low",
              },
            },
            {
              type: "text",
              text: `Analiza esta foto de una comida. Devuelve un JSON con esta estructura EXACTA:
{
  "mealType": "desayuno" | "almuerzo" | "merienda" | "cena" | "snack",
  "description": "descripción breve de la comida en español (máx 60 caracteres)",
  "detectedItems": ["item1", "item2"],
  "estimatedCalories": número aproximado de kcal totales del plato,
  "calorieTier": "bajo" si <300kcal, "medio" si 300-600kcal, "alto" si >600kcal,
  "estimatedProteinG": gramos aproximados de proteína,
  "estimatedCarbsG": gramos aproximados de carbohidratos,
  "estimatedFatG": gramos aproximados de grasa,
  "confidence": número entre 0 y 1 indicando confianza en la estimación
}

Reglas:
- mealType: infiere según los alimentos (huevos/pan/cereal→desayuno, carne/ensalada completa→almuerzo/cena, fruta/yogur/barra→merienda/snack)
- Las calorías y macros son ESTIMACIONES APROXIMADAS, no necesitan ser exactas
- Si no podés identificar la comida claramente, usá confidence < 0.5
- Responde ÚNICAMENTE con el JSON, sin markdown ni texto adicional`,
            },
          ],
        },
      ],
      max_tokens: 500,
    });

    const content = response.choices[0]?.message?.content?.trim() || "";
    let parsed: any;
    try {
      parsed = JSON.parse(content);
    } catch {
      const match = content.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        return null;
      }
    }

    const validMealTypes = ["desayuno", "almuerzo", "merienda", "cena", "snack"];
    const validTiers = ["bajo", "medio", "alto"];

    return {
      mealType: validMealTypes.includes(parsed.mealType) ? parsed.mealType : "almuerzo",
      description: String(parsed.description || "Comida no identificada").slice(0, 120),
      detectedItems: Array.isArray(parsed.detectedItems) ? parsed.detectedItems.map(String).slice(0, 15) : [],
      estimatedCalories: typeof parsed.estimatedCalories === "number" ? Math.max(0, Math.round(parsed.estimatedCalories)) : 0,
      calorieTier: validTiers.includes(parsed.calorieTier) ? parsed.calorieTier : "medio",
      estimatedProteinG: typeof parsed.estimatedProteinG === "number" ? Math.max(0, Math.round(parsed.estimatedProteinG)) : 0,
      estimatedCarbsG: typeof parsed.estimatedCarbsG === "number" ? Math.max(0, Math.round(parsed.estimatedCarbsG)) : 0,
      estimatedFatG: typeof parsed.estimatedFatG === "number" ? Math.max(0, Math.round(parsed.estimatedFatG)) : 0,
      confidence: typeof parsed.confidence === "number" ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5,
    };
  } catch (err: any) {
    console.error(`[meal-vision] analyzeMealPhoto error: ${err.message}`);
    return null;
  }
}
