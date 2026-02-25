import { openai } from "./replit_integrations/image/client";

export interface DetectedIngredient {
  name: string;
  confidence: number;
  categoryHint: "protein" | "carb" | "vegetable" | "fat" | "dairy" | "fruit";
}

const MOCK_INGREDIENTS: DetectedIngredient[] = [
  { name: "Pollo", confidence: 0.92, categoryHint: "protein" },
  { name: "Arroz", confidence: 0.88, categoryHint: "carb" },
  { name: "Brócoli", confidence: 0.85, categoryHint: "vegetable" },
  { name: "Aceite de oliva", confidence: 0.78, categoryHint: "fat" },
  { name: "Leche", confidence: 0.82, categoryHint: "dairy" },
];

export async function analyzeIngredients(imageBase64: string): Promise<DetectedIngredient[]> {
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
                detail: "high",
              },
            },
            {
              type: "text",
              text: `Analiza esta foto de un refrigerador o nevera y detecta todos los ingredientes o alimentos que puedas ver claramente.
              
Para cada ingrediente devuelve un JSON array con objetos con esta estructura:
{
  "name": "nombre del ingrediente en español",
  "confidence": número entre 0 y 1 indicando tu confianza en la detección,
  "categoryHint": una de estas categorías: "protein", "carb", "vegetable", "fat", "dairy", "fruit"
}

Responde ÚNICAMENTE con el JSON array, sin texto adicional ni markdown. Ejemplo:
[{"name":"Pollo","confidence":0.9,"categoryHint":"protein"},{"name":"Manzana","confidence":0.85,"categoryHint":"fruit"}]

Si no puedes detectar ingredientes claramente, devuelve un array vacío: []`,
            },
          ],
        },
      ],
      max_tokens: 1000,
    });

    const content = response.choices[0]?.message?.content?.trim() || "[]";
    let parsed: any[] = [];
    try {
      parsed = JSON.parse(content);
    } catch {
      const match = content.match(/\[[\s\S]*\]/);
      if (match) {
        parsed = JSON.parse(match[0]);
      }
    }

    if (!Array.isArray(parsed)) return [];

    const validCategories = ["protein", "carb", "vegetable", "fat", "dairy", "fruit"] as const;
    const ingredients: DetectedIngredient[] = parsed
      .filter((item: any) => item && typeof item.name === "string")
      .map((item: any) => ({
        name: String(item.name),
        confidence: typeof item.confidence === "number" ? Math.min(1, Math.max(0, item.confidence)) : 0.7,
        categoryHint: validCategories.includes(item.categoryHint) ? item.categoryHint : "vegetable",
      }));

    return ingredients;
  } catch (err: any) {
    console.error(`[fridge-vision] analyzeIngredients error: ${err.message}`);
    return [];
  }
}
