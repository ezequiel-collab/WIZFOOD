import { db } from "./db";
import { foodGroups, conditions, recipes, recipeFoodGroups, recipeConditions } from "@shared/schema";
import { log } from "./index";

export async function seedDatabase() {
  log("Checking if seed data exists...", "seed");

  const existingFg = await db.select().from(foodGroups);
  if (existingFg.length > 0) {
    log("Seed data already exists, skipping.", "seed");
    return;
  }

  log("Seeding database...", "seed");

  // ─── FOOD GROUPS ───
  const fgData = [
    { id: "fg1", name: "Proteínas Magras" },
    { id: "fg2", name: "Carbohidratos Complejos" },
    { id: "fg3", name: "Grasas Saludables" },
    { id: "fg4", name: "Verduras Fibrosas" },
    { id: "fg5", name: "Lácteos" },
    { id: "fg6", name: "Frutas" },
  ];
  await db.insert(foodGroups).values(fgData);

  // ─── CONDITIONS ───
  const cData = [
    { id: "c1", name: "Diabetes Tipo 2" },
    { id: "c2", name: "Hipertensión" },
    { id: "c3", name: "Celiaquía" },
    { id: "c4", name: "Intolerancia a la Lactosa" },
    { id: "c5", name: "Hiperuricemia (Gota)" },
  ];
  await db.insert(conditions).values(cData);

  // ─── RECIPES (15+) ───
  type RD = { id: string; name: string; description: string; calories: number; protein: number; carbs: number; fat: number; macroType: string; image?: string; fgIds: string[]; cIds: string[]; tags?: Record<string, boolean> };
  const recipeData: RD[] = [
    { id: "r1", name: "Pollo a la plancha con brócoli", description: "Pechuga de pollo con brócoli al vapor", calories: 250, protein: 40, carbs: 10, fat: 5, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true } },
    { id: "r2", name: "Salmón con aguacate", description: "Salmón al horno con ensalada de aguacate", calories: 350, protein: 30, carbs: 5, fat: 25, macroType: "KETO", fgIds: ["fg1", "fg3", "fg4"], cIds: ["c5"], tags: { glutenFree: true, lactoseFree: true, isFish: true } },
    { id: "r3", name: "Avena con leche y frutas", description: "Bowl de avena cocida con frutas frescas", calories: 320, protein: 10, carbs: 60, fat: 5, macroType: "HIGH_CARB", fgIds: ["fg2", "fg5", "fg6"], cIds: ["c1", "c4"] },
    { id: "r4", name: "Tostada integral con huevo", description: "Pan integral con huevo revuelto y espinaca", calories: 270, protein: 15, carbs: 30, fat: 10, macroType: "BALANCED", fgIds: ["fg1", "fg2"], cIds: ["c3"], tags: { lactoseFree: true } },
    { id: "r5", name: "Ensalada de atún", description: "Atún con espinaca y aceite de oliva", calories: 250, protein: 25, carbs: 5, fat: 15, macroType: "KETO", fgIds: ["fg1", "fg3", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true } },
    { id: "r6", name: "Arroz con carne magra", description: "Arroz blanco con carne picada magra y verduras", calories: 430, protein: 35, carbs: 50, fat: 10, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true } },
    { id: "r7", name: "Batido de proteína con almendras", description: "Proteína whey con agua y almendras", calories: 210, protein: 30, carbs: 5, fat: 10, macroType: "LOW_CARB", fgIds: ["fg1", "fg3"], cIds: ["c4"], tags: { glutenFree: true } },
    { id: "r8", name: "Ensalada César con pollo", description: "Lechuga romana con pollo grillado y aderezo ligero", calories: 300, protein: 28, carbs: 12, fat: 16, macroType: "BALANCED", fgIds: ["fg1", "fg4", "fg3"], cIds: [], tags: { lactoseFree: true } },
    { id: "r9", name: "Huevos revueltos con aguacate", description: "Huevos revueltos con medio aguacate y semillas", calories: 380, protein: 20, carbs: 6, fat: 32, macroType: "KETO", fgIds: ["fg1", "fg3"], cIds: [], tags: { glutenFree: true, lactoseFree: true } },
    { id: "r10", name: "Pasta integral con pavo", description: "Pasta integral con pechuga de pavo y tomate natural", calories: 410, protein: 30, carbs: 55, fat: 8, macroType: "HIGH_CARB", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c3"], tags: { lactoseFree: true } },
    { id: "r11", name: "Wrap de pollo y verduras", description: "Tortilla de trigo integral con pollo y vegetales", calories: 340, protein: 25, carbs: 35, fat: 12, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c3"], tags: { lactoseFree: true } },
    { id: "r12", name: "Bowl de quinoa con salmón", description: "Quinoa con salmón, pepino y edamame", calories: 420, protein: 32, carbs: 40, fat: 16, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg3", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true } },
    { id: "r13", name: "Omelette de espinaca y queso", description: "Omelette con espinaca fresca y queso bajo en grasa", calories: 280, protein: 22, carbs: 4, fat: 20, macroType: "KETO", fgIds: ["fg1", "fg4", "fg5"], cIds: ["c4"], tags: { glutenFree: true } },
    { id: "r14", name: "Lentejas guisadas", description: "Lentejas con zanahoria, apio y cebolla", calories: 350, protein: 20, carbs: 50, fat: 4, macroType: "HIGH_CARB", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c5"], tags: { glutenFree: true, lactoseFree: true, notForDiverticulosis: true } },
    { id: "r15", name: "Pechuga de pavo al horno", description: "Pavo horneado con hierbas y vegetales asados", calories: 260, protein: 38, carbs: 8, fat: 8, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true } },
    { id: "r16", name: "Yogur griego con nueces y miel", description: "Yogur griego natural con mix de nueces", calories: 290, protein: 18, carbs: 25, fat: 14, macroType: "BALANCED", fgIds: ["fg5", "fg3", "fg6"], cIds: ["c1", "c4"], tags: { glutenFree: true } },
    { id: "r17", name: "Filete de merluza con espárragos", description: "Merluza a la plancha con espárragos trigueros", calories: 220, protein: 30, carbs: 6, fat: 9, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true } },
  ];

  for (const r of recipeData) {
    await db.insert(recipes).values({
      id: r.id, name: r.name, description: r.description,
      calories: r.calories, protein: r.protein, carbs: r.carbs, fat: r.fat,
      macroType: r.macroType, image: r.image || null,
      tags: r.tags || {},
    });
    if (r.fgIds.length > 0) {
      await db.insert(recipeFoodGroups).values(r.fgIds.map(fgId => ({ recipeId: r.id, foodGroupId: fgId })));
    }
    if (r.cIds.length > 0) {
      await db.insert(recipeConditions).values(r.cIds.map(cId => ({ recipeId: r.id, conditionId: cId })));
    }
  }

  log(`Seeded ${fgData.length} food groups, ${cData.length} conditions, ${recipeData.length} recipes.`, "seed");
}
