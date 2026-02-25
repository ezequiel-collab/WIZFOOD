import { db } from "./db";
import { foodGroups, conditions, recipes, recipeFoodGroups, recipeConditions, achievements, ACHIEVEMENT_CATALOG } from "@shared/schema";
import type { RecipeIngredient } from "@shared/schema";
import { log } from "./index";
import { sql } from "drizzle-orm";
import { upsertAchievement } from "./storage";

export async function seedDatabase() {
  log("Checking if seed data exists...", "seed");

  const existingFg = await db.select().from(foodGroups);
  if (existingFg.length > 0) {
    log("Seed data already exists, skipping seed. Running migrations...", "seed");
    await migrateRecipeTags();
    await seedAchievements();
    return;
  }

  log("Seeding database...", "seed");

  const fgData = [
    { id: "fg1", name: "Proteínas Magras" },
    { id: "fg2", name: "Carbohidratos Complejos" },
    { id: "fg3", name: "Grasas Saludables" },
    { id: "fg4", name: "Verduras Fibrosas" },
    { id: "fg5", name: "Lácteos" },
    { id: "fg6", name: "Frutas" },
  ];
  await db.insert(foodGroups).values(fgData);

  const cData = [
    { id: "c1", name: "Diabetes Tipo 2" },
    { id: "c2", name: "Hipertensión" },
    { id: "c3", name: "Celiaquía" },
    { id: "c4", name: "Intolerancia a la Lactosa" },
    { id: "c5", name: "Hiperuricemia (Gota)" },
  ];
  await db.insert(conditions).values(cData);

  type Micro = { fiber?: number; iron?: number; calcium?: number; vitD?: number; vitB12?: number; zinc?: number; magnesium?: number; potassium?: number; sodium?: number; omega3?: number };
  type RD = { id: string; name: string; description: string; calories: number; protein: number; carbs: number; fat: number; macroType: string; image?: string; fgIds: string[]; cIds: string[]; tags?: Record<string, boolean>; micro?: Micro; ingredients: RecipeIngredient[]; country?: string };
  const recipeData: RD[] = [
    { id: "r1", name: "Pollo a la plancha con brócoli", description: "Pechuga de pollo con brócoli al vapor", calories: 250, protein: 40, carbs: 10, fat: 5, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isKosher: true }, micro: { fiber: 3.5, iron: 1.2, calcium: 55, vitD: 0.1, vitB12: 0.4, zinc: 2.5, magnesium: 40, potassium: 520, sodium: 85, omega3: 0.1 },
      ingredients: [{ name: "Pechuga de pollo", quantity: 200, unit: "g" }, { name: "Brócoli", quantity: 150, unit: "g" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }, { name: "Sal", quantity: 1, unit: "pizca" }] },
    { id: "r2", name: "Salmón con aguacate", description: "Salmón al horno con ensalada de aguacate", calories: 350, protein: 30, carbs: 5, fat: 25, macroType: "KETO", fgIds: ["fg1", "fg3", "fg4"], cIds: ["c5"], tags: { glutenFree: true, lactoseFree: true, isFish: true, isKosher: true }, micro: { fiber: 4, iron: 0.8, calcium: 20, vitD: 14, vitB12: 3.2, zinc: 0.7, magnesium: 45, potassium: 680, sodium: 65, omega3: 2.5 },
      ingredients: [{ name: "Salmón fresco", quantity: 180, unit: "g" }, { name: "Aguacate", quantity: 100, unit: "g" }, { name: "Limón", quantity: 1, unit: "ud" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }, { name: "Rúcula", quantity: 30, unit: "g" }] },
    { id: "r3", name: "Avena con leche y frutas", description: "Bowl de avena cocida con frutas frescas", calories: 320, protein: 10, carbs: 60, fat: 5, macroType: "HIGH_CARB", fgIds: ["fg2", "fg5", "fg6"], cIds: ["c1", "c4"], tags: { isKosher: true }, micro: { fiber: 5, iron: 2.5, calcium: 180, vitD: 1, vitB12: 0.5, zinc: 1.8, magnesium: 60, potassium: 350, sodium: 120 },
      ingredients: [{ name: "Copos de avena", quantity: 80, unit: "g" }, { name: "Leche entera", quantity: 200, unit: "ml" }, { name: "Plátano", quantity: 1, unit: "ud" }, { name: "Fresas", quantity: 50, unit: "g" }, { name: "Miel", quantity: 10, unit: "g" }] },
    { id: "r4", name: "Tostada integral con huevo", description: "Pan integral con huevo revuelto y espinaca", calories: 270, protein: 15, carbs: 30, fat: 10, macroType: "BALANCED", fgIds: ["fg1", "fg2"], cIds: ["c3"], tags: { lactoseFree: true, isKosher: true }, micro: { fiber: 3, iron: 2.8, calcium: 60, vitD: 1, vitB12: 0.9, zinc: 1.5, magnesium: 45, potassium: 280, sodium: 350 },
      ingredients: [{ name: "Pan integral", quantity: 2, unit: "rebanadas" }, { name: "Huevo", quantity: 2, unit: "ud" }, { name: "Espinaca fresca", quantity: 30, unit: "g" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }] },
    { id: "r5", name: "Ensalada de atún", description: "Atún con espinaca y aceite de oliva", calories: 250, protein: 25, carbs: 5, fat: 15, macroType: "KETO", fgIds: ["fg1", "fg3", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true, isKosher: true }, micro: { fiber: 2, iron: 3, calcium: 40, vitD: 2, vitB12: 2.5, zinc: 1, magnesium: 50, potassium: 400, sodium: 300, omega3: 1.5 },
      ingredients: [{ name: "Atún en conserva", quantity: 150, unit: "g" }, { name: "Espinaca fresca", quantity: 60, unit: "g" }, { name: "Aceite de oliva", quantity: 15, unit: "ml" }, { name: "Tomate cherry", quantity: 50, unit: "g" }, { name: "Cebolla morada", quantity: 20, unit: "g" }] },
    { id: "r6", name: "Arroz con carne magra", description: "Arroz blanco con carne picada magra y verduras", calories: 430, protein: 35, carbs: 50, fat: 10, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, redMeat: true, isKosher: true }, micro: { fiber: 2, iron: 3.5, calcium: 30, vitD: 0, vitB12: 2, zinc: 5, magnesium: 35, potassium: 450, sodium: 200 },
      ingredients: [{ name: "Arroz blanco", quantity: 80, unit: "g" }, { name: "Carne picada magra", quantity: 150, unit: "g" }, { name: "Pimiento rojo", quantity: 50, unit: "g" }, { name: "Cebolla", quantity: 40, unit: "g" }, { name: "Aceite de oliva", quantity: 10, unit: "ml" }, { name: "Tomate triturado", quantity: 50, unit: "g" }] },
    { id: "r7", name: "Batido de proteína con almendras", description: "Proteína whey con agua y almendras", calories: 210, protein: 30, carbs: 5, fat: 10, macroType: "LOW_CARB", fgIds: ["fg1", "fg3"], cIds: ["c4"], tags: { glutenFree: true, isKosher: true }, micro: { fiber: 2, iron: 1, calcium: 120, vitD: 0, vitB12: 0.3, zinc: 1, magnesium: 70, potassium: 200, sodium: 80 },
      ingredients: [{ name: "Proteína whey", quantity: 30, unit: "g" }, { name: "Almendras", quantity: 20, unit: "g" }, { name: "Agua", quantity: 300, unit: "ml" }] },
    { id: "r8", name: "Ensalada César con pollo", description: "Lechuga romana con pollo grillado y aderezo ligero", calories: 300, protein: 28, carbs: 12, fat: 16, macroType: "BALANCED", fgIds: ["fg1", "fg4", "fg3"], cIds: [], tags: { lactoseFree: true }, micro: { fiber: 3, iron: 1.5, calcium: 80, vitD: 0.2, vitB12: 0.5, zinc: 2, magnesium: 30, potassium: 380, sodium: 450 },
      ingredients: [{ name: "Lechuga romana", quantity: 100, unit: "g" }, { name: "Pechuga de pollo", quantity: 150, unit: "g" }, { name: "Queso parmesano", quantity: 15, unit: "g" }, { name: "Pan tostado", quantity: 20, unit: "g" }, { name: "Aceite de oliva", quantity: 10, unit: "ml" }, { name: "Limón", quantity: 0.5, unit: "ud" }] },
    { id: "r9", name: "Huevos revueltos con aguacate", description: "Huevos revueltos con medio aguacate y semillas", calories: 380, protein: 20, carbs: 6, fat: 32, macroType: "KETO", fgIds: ["fg1", "fg3"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isKosher: true }, micro: { fiber: 5, iron: 2, calcium: 55, vitD: 2, vitB12: 1.5, zinc: 2, magnesium: 50, potassium: 500, sodium: 300, omega3: 0.3 },
      ingredients: [{ name: "Huevo", quantity: 3, unit: "ud" }, { name: "Aguacate", quantity: 80, unit: "g" }, { name: "Semillas de chía", quantity: 10, unit: "g" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }, { name: "Sal", quantity: 1, unit: "pizca" }] },
    { id: "r10", name: "Pasta integral con pavo", description: "Pasta integral con pechuga de pavo y tomate natural", calories: 410, protein: 30, carbs: 55, fat: 8, macroType: "HIGH_CARB", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c3"], tags: { lactoseFree: true, isKosher: true }, micro: { fiber: 6, iron: 2.5, calcium: 35, vitD: 0, vitB12: 0.8, zinc: 3, magnesium: 55, potassium: 500, sodium: 250 },
      ingredients: [{ name: "Pasta integral", quantity: 80, unit: "g" }, { name: "Pechuga de pavo", quantity: 120, unit: "g" }, { name: "Tomate natural", quantity: 100, unit: "g" }, { name: "Cebolla", quantity: 30, unit: "g" }, { name: "Aceite de oliva", quantity: 10, unit: "ml" }, { name: "Albahaca fresca", quantity: 5, unit: "g" }] },
    { id: "r11", name: "Wrap de pollo y verduras", description: "Tortilla de trigo integral con pollo y vegetales", calories: 340, protein: 25, carbs: 35, fat: 12, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c3"], tags: { lactoseFree: true, isKosher: true }, micro: { fiber: 4, iron: 2, calcium: 45, vitD: 0, vitB12: 0.3, zinc: 2, magnesium: 35, potassium: 350, sodium: 400 },
      ingredients: [{ name: "Tortilla integral", quantity: 1, unit: "ud" }, { name: "Pechuga de pollo", quantity: 120, unit: "g" }, { name: "Lechuga", quantity: 30, unit: "g" }, { name: "Tomate", quantity: 40, unit: "g" }, { name: "Pimiento rojo", quantity: 30, unit: "g" }, { name: "Mostaza", quantity: 5, unit: "g" }] },
    { id: "r12", name: "Bowl de quinoa con salmón", description: "Quinoa con salmón, pepino y edamame", calories: 420, protein: 32, carbs: 40, fat: 16, macroType: "BALANCED", fgIds: ["fg1", "fg2", "fg3", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true, isKosher: true }, micro: { fiber: 5, iron: 3, calcium: 50, vitD: 10, vitB12: 2.5, zinc: 2, magnesium: 80, potassium: 600, sodium: 150, omega3: 2 },
      ingredients: [{ name: "Quinoa", quantity: 70, unit: "g" }, { name: "Salmón fresco", quantity: 130, unit: "g" }, { name: "Pepino", quantity: 60, unit: "g" }, { name: "Edamame", quantity: 40, unit: "g" }, { name: "Salsa de soja", quantity: 10, unit: "ml" }, { name: "Semillas de sésamo", quantity: 5, unit: "g" }] },
    { id: "r13", name: "Omelette de espinaca y queso", description: "Omelette con espinaca fresca y queso bajo en grasa", calories: 280, protein: 22, carbs: 4, fat: 20, macroType: "KETO", fgIds: ["fg1", "fg4", "fg5"], cIds: ["c4"], tags: { glutenFree: true, isKosher: true }, micro: { fiber: 1, iron: 3, calcium: 200, vitD: 1.5, vitB12: 1.2, zinc: 2, magnesium: 40, potassium: 350, sodium: 380 },
      ingredients: [{ name: "Huevo", quantity: 3, unit: "ud" }, { name: "Espinaca fresca", quantity: 50, unit: "g" }, { name: "Queso bajo en grasa", quantity: 30, unit: "g" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }, { name: "Sal", quantity: 1, unit: "pizca" }] },
    { id: "r14", name: "Lentejas guisadas", description: "Lentejas con zanahoria, apio y cebolla", calories: 350, protein: 20, carbs: 50, fat: 4, macroType: "HIGH_CARB", fgIds: ["fg1", "fg2", "fg4"], cIds: ["c5"], tags: { glutenFree: true, lactoseFree: true, notForDiverticulosis: true, legumes: true, isKosher: true }, micro: { fiber: 12, iron: 6, calcium: 50, vitD: 0, vitB12: 0, zinc: 3, magnesium: 60, potassium: 700, sodium: 15 },
      ingredients: [{ name: "Lentejas", quantity: 100, unit: "g" }, { name: "Zanahoria", quantity: 50, unit: "g" }, { name: "Apio", quantity: 30, unit: "g" }, { name: "Cebolla", quantity: 40, unit: "g" }, { name: "Aceite de oliva", quantity: 5, unit: "ml" }, { name: "Pimentón", quantity: 2, unit: "g" }] },
    { id: "r15", name: "Pechuga de pavo al horno", description: "Pavo horneado con hierbas y vegetales asados", calories: 260, protein: 38, carbs: 8, fat: 8, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isKosher: true }, micro: { fiber: 2, iron: 1.5, calcium: 25, vitD: 0, vitB12: 0.8, zinc: 3, magnesium: 35, potassium: 400, sodium: 100 },
      ingredients: [{ name: "Pechuga de pavo", quantity: 200, unit: "g" }, { name: "Calabacín", quantity: 80, unit: "g" }, { name: "Pimiento rojo", quantity: 50, unit: "g" }, { name: "Aceite de oliva", quantity: 10, unit: "ml" }, { name: "Romero", quantity: 2, unit: "g" }, { name: "Ajo", quantity: 5, unit: "g" }] },
    { id: "r16", name: "Yogur griego con nueces y miel", description: "Yogur griego natural con mix de nueces", calories: 290, protein: 18, carbs: 25, fat: 14, macroType: "BALANCED", fgIds: ["fg5", "fg3", "fg6"], cIds: ["c1", "c4"], tags: { glutenFree: true, isKosher: true }, micro: { fiber: 1.5, iron: 0.5, calcium: 180, vitD: 0, vitB12: 1, zinc: 2, magnesium: 50, potassium: 300, sodium: 60 },
      ingredients: [{ name: "Yogur griego natural", quantity: 200, unit: "g" }, { name: "Nueces", quantity: 20, unit: "g" }, { name: "Miel", quantity: 15, unit: "g" }, { name: "Arándanos", quantity: 30, unit: "g" }] },
    { id: "r17", name: "Filete de merluza con espárragos", description: "Merluza a la plancha con espárragos trigueros", calories: 220, protein: 30, carbs: 6, fat: 9, macroType: "LOW_CARB", fgIds: ["fg1", "fg4"], cIds: [], tags: { glutenFree: true, lactoseFree: true, isFish: true, isKosher: true }, micro: { fiber: 2.5, iron: 1, calcium: 35, vitD: 3, vitB12: 1.5, zinc: 0.8, magnesium: 35, potassium: 400, sodium: 100, omega3: 0.8 },
      ingredients: [{ name: "Merluza", quantity: 200, unit: "g" }, { name: "Espárragos trigueros", quantity: 120, unit: "g" }, { name: "Aceite de oliva", quantity: 10, unit: "ml" }, { name: "Limón", quantity: 0.5, unit: "ud" }, { name: "Sal", quantity: 1, unit: "pizca" }] },
  ];

  for (const r of recipeData) {
    await db.insert(recipes).values({
      id: r.id, name: r.name, description: r.description,
      calories: r.calories, protein: r.protein, carbs: r.carbs, fat: r.fat,
      macroType: r.macroType, image: r.image || null,
      tags: r.tags || {},
      micronutrients: r.micro || {},
      ingredients: r.ingredients || [],
      country: r.country || null,
    });
    if (r.fgIds.length > 0) {
      await db.insert(recipeFoodGroups).values(r.fgIds.map(fgId => ({ recipeId: r.id, foodGroupId: fgId })));
    }
    if (r.cIds.length > 0) {
      await db.insert(recipeConditions).values(r.cIds.map(cId => ({ recipeId: r.id, conditionId: cId })));
    }
  }

  log(`Seeded ${fgData.length} food groups, ${cData.length} conditions, ${recipeData.length} recipes.`, "seed");

  await migrateRecipeTags();
  await seedAchievements();
}

async function migrateRecipeTags() {
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"isKosher": true}'::jsonb WHERE id IN ('r1','r2','r3','r4','r5','r6','r7','r9','r10','r11','r12','r13','r14','r15','r16','r17')`);
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"redMeat": true}'::jsonb WHERE id = 'r6'`);
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"legumes": true}'::jsonb WHERE id = 'r14'`);
  await db.execute(sql`UPDATE recipes SET data_complete = true WHERE calories > 0 AND protein > 0 AND carbs > 0 AND fat > 0`);
  await db.execute(sql`UPDATE recipes SET serving_grams = 100 WHERE serving_grams IS NULL OR serving_grams = 0`);
  log("Recipe tags & nutrition migration applied.", "seed");
}

async function seedAchievements() {
  for (const a of ACHIEVEMENT_CATALOG) {
    await upsertAchievement(a);
  }
  log(`Seeded ${ACHIEVEMENT_CATALOG.length} achievements.`, "seed");
}
