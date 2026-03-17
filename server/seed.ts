import { db } from "./db";
import { foodGroups, conditions, recipes, recipeFoodGroups, recipeConditions, achievements, users, ACHIEVEMENT_CATALOG, ingredientCatalog, normalizeIngredientName, splitCompoundIngredient } from "@shared/schema";
import type { RecipeIngredient } from "@shared/schema";
import { log } from "./index";
import { sql, eq } from "drizzle-orm";
import { upsertAchievement, upsertIngredientCatalog, findIngredientByCanonical } from "./storage";
import { hashPassword } from "./auth";

export async function seedDatabase() {
  log("Checking if seed data exists...", "seed");

  const existingFg = await db.select().from(foodGroups);
  if (existingFg.length > 0) {
    log("Seed data already exists, skipping seed. Running migrations...", "seed");
    await migrateLoginLogs();
    await migrateRecipeTags();
    await seedAchievements();
    await seedAdminUser();
    await migrateRecipeOwnership();
    await migrateIngredientCatalog();
    await migrateRecipeNameNormalized();
    await migratePlanTemplateColumns();
    await migrateTemplateAssignments();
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
  await migrateRecipeNameNormalized();
  await migratePlanTemplateColumns();
}

async function migrateRecipeTags() {
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"isKosher": true}'::jsonb WHERE id IN ('r1','r2','r3','r4','r5','r6','r7','r9','r10','r11','r12','r13','r14','r15','r16','r17')`);
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"redMeat": true}'::jsonb WHERE id = 'r6'`);
  await db.execute(sql`UPDATE recipes SET tags = tags || '{"legumes": true}'::jsonb WHERE id = 'r14'`);
  await db.execute(sql`UPDATE recipes SET data_complete = true WHERE calories > 0 AND protein > 0 AND carbs > 0 AND fat > 0`);
  await db.execute(sql`UPDATE recipes SET serving_grams = 100 WHERE serving_grams IS NULL OR serving_grams = 0`);

  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS steps jsonb DEFAULT '[]'`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS prep_time_min integer`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS difficulty text`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS batch_cooking_notes text`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS local_replacements jsonb DEFAULT '[]'`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS pathology_checks jsonb DEFAULT '{}'`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS meal_slot text`);

  await migrateRecipeExtendedData();
  log("Recipe tags & nutrition migration applied.", "seed");
}

async function migrateRecipeExtendedData() {
  const hasData = await db.execute(sql`SELECT meal_slot FROM recipes WHERE id = 'r1' LIMIT 1`);
  if (hasData.rows?.[0]?.meal_slot) return;

  const updates: Record<string, { mealSlot: string; difficulty: string; prepTimeMin: number; steps: string[]; batchCookingNotes: string; pathologyChecks: Record<string, boolean>; tags?: Record<string, boolean> }> = {
    r1: { mealSlot: 'almuerzo', difficulty: 'fácil', prepTimeMin: 20, steps: ['Salpimentar la pechuga de pollo', 'Cocinar a la plancha 6 min por lado', 'Hervir brócoli al vapor 5 min', 'Servir con un hilo de aceite de oliva'], batchCookingNotes: 'Cocinar 3-4 pechugas y guardar en tupper. El brócoli se cocina fresco.', pathologyChecks: {}, tags: { isPollo: true } },
    r2: { mealSlot: 'cena', difficulty: 'media', prepTimeMin: 25, steps: ['Precalentar horno a 200°C', 'Colocar salmón en bandeja con aceite y limón', 'Hornear 15 min', 'Preparar ensalada de aguacate y rúcula', 'Servir juntos'], batchCookingNotes: 'El salmón se puede hornear en batch para 3 días. El aguacate cortar al momento.', pathologyChecks: { notForGout: true } },
    r3: { mealSlot: 'desayuno', difficulty: 'fácil', prepTimeMin: 10, steps: ['Calentar leche en olla', 'Agregar avena y cocinar 5 min revolviendo', 'Servir con plátano en rodajas, fresas y miel'], batchCookingNotes: 'Preparar overnight oats para 3 días en frascos.', pathologyChecks: { notForDiabetes2: true, notForLactoseIntolerance: true } },
    r4: { mealSlot: 'desayuno', difficulty: 'fácil', prepTimeMin: 10, steps: ['Tostar pan integral', 'Revolver huevos con espinaca en sartén con aceite', 'Servir sobre tostadas'], batchCookingNotes: 'No aplica, mejor preparar fresco.', pathologyChecks: { notForCeliac: true } },
    r5: { mealSlot: 'almuerzo', difficulty: 'fácil', prepTimeMin: 10, steps: ['Escurrir atún', 'Mezclar con espinaca, tomate cherry y cebolla', 'Aliñar con aceite de oliva'], batchCookingNotes: 'Preparar base de ensalada para 2 días. Agregar atún al momento.', pathologyChecks: {} },
    r6: { mealSlot: 'almuerzo', difficulty: 'media', prepTimeMin: 30, steps: ['Cocinar arroz según instrucciones', 'Sofreír cebolla y pimiento en aceite', 'Agregar carne picada y dorar', 'Incorporar tomate triturado y cocinar 10 min', 'Servir arroz con la carne'], batchCookingNotes: 'Cocinar arroz y carne por separado en batch. Dura 3-4 días refrigerado.', pathologyChecks: {} },
    r7: { mealSlot: 'merienda', difficulty: 'fácil', prepTimeMin: 5, steps: ['Agregar proteína whey al agua', 'Batir bien', 'Agregar almendras al vaso'], batchCookingNotes: 'No aplica, preparar al momento.', pathologyChecks: { notForLactoseIntolerance: true } },
    r8: { mealSlot: 'almuerzo', difficulty: 'fácil', prepTimeMin: 15, steps: ['Grillar pechuga de pollo y cortar en tiras', 'Lavar y trocear lechuga romana', 'Rallar queso parmesano', 'Tostar trozos de pan', 'Mezclar todo con aceite y limón'], batchCookingNotes: 'Grillar pollo para 3 días. Ensamblar al momento.', pathologyChecks: {}, tags: { isPollo: true } },
    r9: { mealSlot: 'desayuno', difficulty: 'fácil', prepTimeMin: 10, steps: ['Batir huevos', 'Cocinar revolviendo en sartén con aceite', 'Cortar aguacate en láminas', 'Servir con semillas de chía'], batchCookingNotes: 'No aplica, preparar fresco.', pathologyChecks: {} },
    r10: { mealSlot: 'almuerzo', difficulty: 'media', prepTimeMin: 25, steps: ['Cocinar pasta integral al dente', 'Sofreír cebolla con aceite', 'Agregar pavo en trozos y dorar', 'Incorporar tomate natural y albahaca', 'Mezclar con la pasta'], batchCookingNotes: 'Cocinar salsa de pavo en batch para 3 porciones. Pasta cocinar al momento.', pathologyChecks: { notForCeliac: true } },
    r11: { mealSlot: 'almuerzo', difficulty: 'fácil', prepTimeMin: 10, steps: ['Cocinar pollo a la plancha y cortar en tiras', 'Calentar tortilla', 'Rellenar con pollo, lechuga, tomate, pimiento', 'Agregar mostaza y enrollar'], batchCookingNotes: 'Cocinar pollo en batch. Armar wraps al momento.', pathologyChecks: { notForCeliac: true }, tags: { isPollo: true } },
    r12: { mealSlot: 'almuerzo', difficulty: 'media', prepTimeMin: 30, steps: ['Cocinar quinoa en agua con sal', 'Cocinar salmón a la plancha', 'Cortar pepino en rodajas', 'Armar bowl: quinoa, salmón, pepino, edamame', 'Agregar salsa de soja y sésamo'], batchCookingNotes: 'Quinoa y salmón se pueden preparar para 2-3 días.', pathologyChecks: {} },
    r13: { mealSlot: 'desayuno', difficulty: 'fácil', prepTimeMin: 10, steps: ['Batir huevos', 'Saltear espinaca en sartén', 'Verter huevos sobre espinaca', 'Agregar queso y doblar cuando cuaje', 'Cocinar 1 min más'], batchCookingNotes: 'No aplica, preparar fresco.', pathologyChecks: { notForLactoseIntolerance: true } },
    r14: { mealSlot: 'almuerzo', difficulty: 'media', prepTimeMin: 40, steps: ['Remojar lentejas 1h o usar cocidas', 'Sofreír cebolla, zanahoria y apio', 'Agregar lentejas y cubrir con agua', 'Cocinar 25-30 min hasta tiernas', 'Agregar pimentón al final'], batchCookingNotes: 'Excelente para batch cooking: cocinar olla completa y porcionar para 4-5 días.', pathologyChecks: { notForGout: true } },
    r15: { mealSlot: 'cena', difficulty: 'media', prepTimeMin: 35, steps: ['Precalentar horno a 190°C', 'Condimentar pavo con romero y ajo', 'Cortar verduras y colocar alrededor', 'Hornear 25-30 min'], batchCookingNotes: 'Hornear 2-3 pechugas de pavo juntas. Las verduras asadas duran 3 días.', pathologyChecks: {} },
    r16: { mealSlot: 'merienda', difficulty: 'fácil', prepTimeMin: 5, steps: ['Servir yogur griego en bowl', 'Agregar nueces, miel y arándanos'], batchCookingNotes: 'No aplica, preparar al momento.', pathologyChecks: { notForDiabetes2: true, notForLactoseIntolerance: true } },
    r17: { mealSlot: 'cena', difficulty: 'fácil', prepTimeMin: 15, steps: ['Cocinar espárragos a la plancha 3-4 min', 'Cocinar merluza a la plancha 4 min por lado', 'Exprimir limón sobre el pescado', 'Servir juntos'], batchCookingNotes: 'Merluza mejor fresca. Espárragos se pueden cocinar en batch.', pathologyChecks: {} },
  };

  const localReplacements: Record<string, Array<{ ingredient: string; replacement: string; country: string }>> = {
    r2: [{ ingredient: 'Aguacate', replacement: 'Palta', country: 'AR' }, { ingredient: 'Aguacate', replacement: 'Palta', country: 'UY' }, { ingredient: 'Aguacate', replacement: 'Palta', country: 'CL' }],
    r3: [{ ingredient: 'Plátano', replacement: 'Banana', country: 'AR' }, { ingredient: 'Plátano', replacement: 'Banana', country: 'UY' }],
    r9: [{ ingredient: 'Aguacate', replacement: 'Palta', country: 'AR' }, { ingredient: 'Aguacate', replacement: 'Palta', country: 'CL' }],
    r14: [{ ingredient: 'Pimentón', replacement: 'Páprika', country: 'MX' }],
  };

  const ingredientFoodGroups: Record<string, string> = {
    'Pechuga de pollo': 'Proteínas Magras', 'Salmón fresco': 'Proteínas Magras', 'Atún en conserva': 'Proteínas Magras',
    'Carne picada magra': 'Proteínas Magras', 'Pechuga de pavo': 'Proteínas Magras', 'Huevo': 'Proteínas Magras',
    'Proteína whey': 'Proteínas Magras', 'Merluza': 'Proteínas Magras', 'Lentejas': 'Proteínas Magras',
    'Edamame': 'Proteínas Magras', 'Queso parmesano': 'Lácteos', 'Queso bajo en grasa': 'Lácteos',
    'Yogur griego natural': 'Lácteos', 'Leche entera': 'Lácteos',
    'Arroz blanco': 'Carbohidratos Complejos', 'Pasta integral': 'Carbohidratos Complejos',
    'Pan integral': 'Carbohidratos Complejos', 'Tortilla integral': 'Carbohidratos Complejos',
    'Copos de avena': 'Carbohidratos Complejos', 'Quinoa': 'Carbohidratos Complejos', 'Pan tostado': 'Carbohidratos Complejos',
    'Aceite de oliva': 'Grasas Saludables', 'Aguacate': 'Grasas Saludables', 'Nueces': 'Grasas Saludables',
    'Almendras': 'Grasas Saludables', 'Semillas de chía': 'Grasas Saludables', 'Semillas de sésamo': 'Grasas Saludables',
    'Miel': 'Grasas Saludables',
    'Brócoli': 'Verduras Fibrosas', 'Espinaca fresca': 'Verduras Fibrosas', 'Lechuga romana': 'Verduras Fibrosas',
    'Lechuga': 'Verduras Fibrosas', 'Rúcula': 'Verduras Fibrosas', 'Tomate': 'Verduras Fibrosas',
    'Tomate cherry': 'Verduras Fibrosas', 'Tomate natural': 'Verduras Fibrosas', 'Tomate triturado': 'Verduras Fibrosas',
    'Pimiento rojo': 'Verduras Fibrosas', 'Cebolla': 'Verduras Fibrosas', 'Cebolla morada': 'Verduras Fibrosas',
    'Zanahoria': 'Verduras Fibrosas', 'Apio': 'Verduras Fibrosas', 'Pepino': 'Verduras Fibrosas',
    'Calabacín': 'Verduras Fibrosas', 'Espárragos trigueros': 'Verduras Fibrosas', 'Albahaca fresca': 'Verduras Fibrosas',
    'Mostaza': 'Verduras Fibrosas', 'Romero': 'Verduras Fibrosas', 'Ajo': 'Verduras Fibrosas',
    'Plátano': 'Frutas', 'Fresas': 'Frutas', 'Arándanos': 'Frutas', 'Limón': 'Frutas',
  };

  for (const [id, data] of Object.entries(updates)) {
    const mergedTags = data.tags || {};
    await db.execute(sql`UPDATE recipes SET
      meal_slot = ${data.mealSlot},
      difficulty = ${data.difficulty},
      prep_time_min = ${data.prepTimeMin},
      steps = ${JSON.stringify(data.steps)}::jsonb,
      batch_cooking_notes = ${data.batchCookingNotes},
      pathology_checks = ${JSON.stringify(data.pathologyChecks)}::jsonb,
      local_replacements = ${JSON.stringify(localReplacements[id] || [])}::jsonb,
      tags = tags || ${JSON.stringify(mergedTags)}::jsonb
    WHERE id = ${id}`);
  }

  const allRecipes = await db.execute(sql`SELECT id, ingredients FROM recipes`);
  for (const row of allRecipes.rows) {
    const ings = (row.ingredients as any[]) || [];
    let changed = false;
    for (const ing of ings) {
      if (!ing.foodGroup && ingredientFoodGroups[ing.name]) {
        ing.foodGroup = ingredientFoodGroups[ing.name];
        changed = true;
      }
    }
    if (changed) {
      await db.execute(sql`UPDATE recipes SET ingredients = ${JSON.stringify(ings)}::jsonb WHERE id = ${row.id}`);
    }
  }

  log("Extended recipe data migration applied.", "seed");
}

async function migrateRecipeOwnership() {
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS owner_nutritionist_id varchar`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS is_global boolean NOT NULL DEFAULT false`);
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS created_by_role text`);

  const needsMigration = await db.execute(sql`
    SELECT COUNT(*) as cnt FROM recipes 
    WHERE owner_nutritionist_id IS NULL AND is_global = false
  `);
  const count = Number(needsMigration.rows?.[0]?.cnt || 0);
  if (count === 0) return;

  const [admin] = await db.select().from(users).where(eq(users.role, 'ADMIN'));
  const adminId = admin?.id || null;

  await db.execute(sql`
    UPDATE recipes SET 
      is_global = true,
      created_by_role = CASE 
        WHEN created_by IS NOT NULL THEN (SELECT role FROM users WHERE id = recipes.created_by)
        ELSE 'ADMIN'
      END,
      owner_nutritionist_id = CASE
        WHEN created_by IS NOT NULL AND (SELECT role FROM users WHERE id = recipes.created_by) = 'B2B' 
          THEN created_by
        ELSE NULL
      END
    WHERE owner_nutritionist_id IS NULL AND is_global = false
  `);

  await db.execute(sql`
    UPDATE recipes SET is_global = false
    WHERE owner_nutritionist_id IS NOT NULL
  `);

  log("Recipe ownership migration applied.", "seed");
}

async function seedAchievements() {
  for (const a of ACHIEVEMENT_CATALOG) {
    await upsertAchievement(a);
  }
  log(`Seeded ${ACHIEVEMENT_CATALOG.length} achievements.`, "seed");
}

async function seedAdminUser() {
  const adminEmail = "admin@wizfood.app";
  const [existing] = await db.select().from(users).where(eq(users.email, adminEmail));
  if (existing) {
    log("Default admin (admin@wizfood.app) already exists — NOT overwriting.", "seed");
  } else {
    await db.insert(users).values({
      email: adminEmail,
      name: "Admin",
      password: hashPassword("WizAdmin2024!"),
      role: "ADMIN",
      adminVerified: true,
      staffVerified: true,
    });
    log("Admin user seeded (admin@wizfood.app).", "seed");
  }

  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (envEmail && envPassword && envEmail !== adminEmail) {
    const [envExisting] = await db.select().from(users).where(eq(users.email, envEmail));
    if (envExisting) {
      log(`Custom admin (${envEmail}) already exists — NOT overwriting.`, "seed");
    } else {
      if (envPassword.length < 6) {
        log(`ADMIN_PASSWORD too short (min 6 chars) — skipping custom admin seed.`, "seed");
        return;
      }
      await db.insert(users).values({
        email: envEmail,
        name: envEmail.split("@")[0],
        password: hashPassword(envPassword),
        role: "ADMIN",
        adminVerified: true,
        staffVerified: true,
      });
      log(`Custom admin seeded (${envEmail}).`, "seed");
    }
  }
}

async function migrateIngredientCatalog() {
  const allRecipes = await db.select({ id: recipes.id, ingredients: recipes.ingredients }).from(recipes);

  const needsLink = allRecipes.some(r => {
    const ings = (r.ingredients || []) as RecipeIngredient[];
    return ings.some(i => i.name && i.name.trim() && !i.canonicalId);
  });

  if (!needsLink) return;

  log("Migrating ingredient catalog — linking canonicalIds...", "seed");
  let catalogCreated = 0;
  let recipesUpdated = 0;

  for (const r of allRecipes) {
    const ings = (r.ingredients || []) as RecipeIngredient[];
    if (ings.length === 0) continue;

    let changed = false;
    const updated: RecipeIngredient[] = [];

    for (const ing of ings) {
      if (!ing.name || !ing.name.trim() || ing.canonicalId) {
        updated.push(ing);
        continue;
      }

      const { canonical, preparationTag } = normalizeIngredientName(ing.name);
      let entry = await findIngredientByCanonical(canonical);
      if (!entry) {
        const aliases: string[] = [];
        if (ing.name.trim().toLowerCase() !== canonical.toLowerCase()) {
          aliases.push(ing.name.trim());
        }
        entry = await upsertIngredientCatalog({
          canonicalName: canonical,
          aliases,
          foodGroup: ing.foodGroup || null,
          isGlobal: true,
        });
        catalogCreated++;
      } else {
        const rawLower = ing.name.trim().toLowerCase();
        const existingAliases = ((entry.aliases || []) as string[]).map(a => a.toLowerCase());
        if (rawLower !== entry.canonicalName.toLowerCase() && !existingAliases.includes(rawLower)) {
          await upsertIngredientCatalog({ canonicalName: entry.canonicalName, aliases: [ing.name.trim()] });
        }
      }

      updated.push({
        ...ing,
        canonicalId: entry.id,
        preparationTag: preparationTag || ing.preparationTag || undefined,
      });
      changed = true;
    }

    if (changed) {
      await db.update(recipes).set({ ingredients: updated }).where(eq(recipes.id, r.id));
      recipesUpdated++;
    }
  }

  log(`Ingredient catalog migration: ${catalogCreated} new entries, ${recipesUpdated} recipes updated with canonicalIds.`, "seed");
}

async function migrateRecipeNameNormalized() {
  await db.execute(sql`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS name_normalized text`);

  const needsNorm = await db.execute(sql`SELECT COUNT(*) as cnt FROM recipes WHERE name_normalized IS NULL AND name IS NOT NULL`);
  const count = Number((needsNorm.rows?.[0] as any)?.cnt || 0);

  if (count > 0) {
    await db.execute(sql`
      UPDATE recipes
      SET name_normalized = lower(
        translate(
          normalize(name, NFD),
          E'\u0300\u0301\u0302\u0303\u0308\u030a\u030b\u030c\u0327',
          ''
        )
      )
      WHERE name_normalized IS NULL
    `);
    log(`Recipe name_normalized migration: ${count} recipes normalized.`, "seed");
  }

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    log(`Dev mode — skipping trigram index creation (managed at runtime in production only).`, "seed");
    return;
  }

  let hasTrgm = false;
  try {
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    hasTrgm = true;
  } catch (e: any) {
    try {
      const extCheck = await db.execute(sql`SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'`);
      hasTrgm = (extCheck.rows?.length || 0) > 0;
    } catch { hasTrgm = false; }
    if (!hasTrgm) {
      log(`pg_trgm extension not available — will use btree fallback index.`, "seed");
    }
  }

  if (hasTrgm) {
    try {
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS idx_recipes_name_normalized_trgm
        ON recipes USING gin (name_normalized gin_trgm_ops)
      `);
      log(`GIN trigram index on name_normalized active.`, "seed");
    } catch (e: any) {
      log(`GIN trigram index failed (${e.message}), falling back to btree.`, "seed");
      hasTrgm = false;
    }
  }

  if (!hasTrgm) {
    try {
      await db.execute(sql`DROP INDEX IF EXISTS idx_recipes_name_normalized_trgm`);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS idx_recipes_name_normalized_btree
        ON recipes USING btree (name_normalized)
      `);
      log(`Btree fallback index on name_normalized created.`, "seed");
    } catch (e: any) {
      log(`Btree fallback index note: ${e.message}`, "seed");
    }
  }
}

async function migratePlanTemplateColumns() {
  await db.execute(sql`ALTER TABLE plan_templates ADD COLUMN IF NOT EXISTS is_global boolean NOT NULL DEFAULT false`);
  await db.execute(sql`ALTER TABLE plan_templates ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false`);
  await db.execute(sql`ALTER TABLE plan_templates ADD COLUMN IF NOT EXISTS source_template_id varchar`);
  await db.execute(sql`ALTER TABLE plan_templates ADD COLUMN IF NOT EXISTS owner_nutritionist_id varchar`);
}

async function migrateTemplateAssignments() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS template_assignments (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      template_id varchar NOT NULL,
      nutritionist_id varchar NOT NULL,
      assigned_by_admin_id varchar NOT NULL,
      created_at timestamp DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_template_assignments_unique
    ON template_assignments (template_id, nutritionist_id)
  `);
  log("Template assignments migration applied.", "seed");
}

async function migrateLoginLogs() {
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamp`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS login_logs (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id varchar NOT NULL,
      logged_at timestamp DEFAULT now()
    )
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS login_logs_user_idx ON login_logs (user_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS login_logs_logged_at_idx ON login_logs (logged_at)`);
  log("Login logs migration applied.", "seed");
}
