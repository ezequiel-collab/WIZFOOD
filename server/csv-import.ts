import Papa from "papaparse";
import type {
  RecipeTags,
  RecipeMicronutrients,
  RecipeIngredient,
  RecipePathologyChecks,
  RecipeLocalReplacement,
  MealSlot,
  DifficultyLevel,
} from "@shared/schema";
import { MACRO_TYPES, type MacroType, ALLOWED_COUNTRY_CODES, COUNTRY_OPTIONS } from "@shared/schema";

export interface CsvRowResult {
  rowNumber: number;
  title: string;
  mealSlot: MealSlot | null;
  warnings: string[];
  errors: string[];
  nutritionIncomplete: boolean;
  microsIncomplete: boolean;
  ingredientsNormalized: boolean;
  recipe: ParsedRecipe | null;
}

export interface ParsedRecipe {
  name: string;
  description: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  macroType: string;
  ingredients: RecipeIngredient[];
  tags: RecipeTags;
  micronutrients: RecipeMicronutrients;
  pathologyChecks: RecipePathologyChecks;
  steps: string[];
  prepTimeMin: number | null;
  difficulty: DifficultyLevel | null;
  batchCookingNotes: string;
  localReplacements: RecipeLocalReplacement[];
  mealSlot: MealSlot | null;
  country: string;
  servingGrams: number;
  nutriSource: string;
  dataComplete: boolean;
}

export interface CsvImportResult {
  rows: CsvRowResult[];
  globalWarnings: string[];
  globalErrors: string[];
  totalRecipes: number;
  validRecipes: number;
}

function normalizeHeader(h: string): string {
  let s = h.toLowerCase().trim();
  s = s.replace(/\s+/g, " ");
  s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  s = s.replace(/[^a-z0-9]/g, "_");
  s = s.replace(/_+/g, "_").replace(/^_|_$/g, "");
  return s;
}

const HEADER_ALIASES: Record<string, string> = {
  es_peseado: "es_pescado",
  calorias: "kcal",
  calorias_kcal: "kcal",
  pais: "pais",
  country: "pais",
  tipo_de_macros: "tipo_macro",
  tipo_macros: "tipo_macro",
  macro_type: "tipo_macro",
  macrotype: "tipo_macro",
};

function resolveHeader(normalized: string): string {
  return HEADER_ALIASES[normalized] || normalized;
}

function parseNumber(val: string | undefined | null): { value: number; empty: boolean } {
  if (val === undefined || val === null || val.toString().trim() === "") {
    return { value: 0, empty: true };
  }
  const cleaned = val.toString().trim().replace(",", ".");
  const n = parseFloat(cleaned);
  if (isNaN(n)) return { value: 0, empty: true };
  return { value: Math.round(n * 100) / 100, empty: false };
}

function parseBool(val: string | undefined | null): boolean {
  if (val === undefined || val === null) return false;
  const s = val.toString().trim().toLowerCase();
  return ["true", "1", "si", "sí", "s", "y", "yes"].includes(s);
}

function parseMealSlot(tipo: string): MealSlot | null {
  const t = tipo.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const SLOT_MAP: Record<string, MealSlot> = {
    desayuno: "desayuno",
    breakfast: "desayuno",
    merienda: "merienda",
    snack: "merienda",
    colacion: "merienda",
    tentempie: "merienda",
    almuerzo: "almuerzo",
    lunch: "almuerzo",
    comida: "almuerzo",
    cena: "cena",
    dinner: "cena",
  };
  if (SLOT_MAP[t]) return SLOT_MAP[t];
  for (const [key, slot] of Object.entries(SLOT_MAP)) {
    if (t.startsWith(key)) return slot;
  }
  return null;
}

function parseDifficulty(val: string | undefined): DifficultyLevel | null {
  if (!val) return null;
  const s = val.trim().toLowerCase();
  if (s === "muy baja" || s === "baja" || s === "facil" || s === "fácil") return "fácil";
  if (s === "media" || s === "moderada") return "media";
  if (s === "alta" || s === "difícil" || s === "dificil" || s === "muy alta") return "difícil";
  return "media";
}

function parsePrepTime(val: string | undefined): number | null {
  if (!val) return null;
  const m = val.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

function parseSteps(val: string | undefined): string[] {
  if (!val || !val.trim()) return [];
  if (/\d+\.\s+/.test(val)) {
    return val
      .split(/\s*\d+\.\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (val.includes("\n")) {
    return val.split("\n").map((s) => s.trim()).filter(Boolean);
  }
  return [val.trim()];
}

const FOOD_GROUP_MAP: Record<string, string> = {
  proteinas: "Proteínas Magras",
  "proteinas magras": "Proteínas Magras",
  proteina: "Proteínas Magras",
  carbohidratos: "Carbohidratos Complejos",
  "carbohidratos complejos": "Carbohidratos Complejos",
  carbs: "Carbohidratos Complejos",
  grasas: "Grasas Saludables",
  "grasas saludables": "Grasas Saludables",
  verduras: "Verduras Fibrosas",
  "verduras fibrosas": "Verduras Fibrosas",
  vegetales: "Verduras Fibrosas",
  lacteos: "Lácteos",
  frutas: "Frutas",
  fruta: "Frutas",
};

function normalizeFoodGroupKey(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function splitIngredientString(raw: string): string[] {
  let parts = raw.split(/[;\n|]/).map(s => s.trim()).filter(Boolean);

  if (parts.length <= 1 && raw.includes(",")) {
    const commaSmartSplit = raw.split(/,(?=\s*\d)/);
    if (commaSmartSplit.length > 1) {
      parts = commaSmartSplit.map(s => s.trim()).filter(Boolean);
    } else {
      const unitPattern = /,(?=\s*\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml|l|u|un|unidad|unidades|taza|tazas|cucharada|cucharadas|cucharadita|cucharaditas|cdas?|cdta|pizca|pizcas|rebanada|rebanadas)\b)/i;
      const unitSplit = raw.split(unitPattern);
      if (unitSplit.length > 1) {
        parts = unitSplit.map(s => s.trim()).filter(Boolean);
      }
    }
  }

  if (parts.length === 1) {
    const gPattern = /\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml|l)\b/gi;
    const gMatches = parts[0].match(gPattern);
    if (gMatches && gMatches.length >= 2) {
      const fallback = parts[0].split(/,/).map(s => s.trim()).filter(Boolean);
      if (fallback.length >= 2) {
        parts = fallback;
      }
    }
  }

  return parts;
}

function parseIngredients(raw: string | undefined, warnings: string[]): { ingredients: RecipeIngredient[]; normalized: boolean } {
  if (!raw || !raw.trim()) return { ingredients: [], normalized: false };
  const rawParts = raw.split(/[;\n]/).map(s => s.trim()).filter(Boolean);
  const lines = splitIngredientString(raw);
  const normalized = lines.length > rawParts.length || (rawParts.length === 1 && lines.length > 1);
  const result: RecipeIngredient[] = [];

  for (const line of lines) {
    const groupMatch = line.match(/\(([^)]+)\)\s*$/);
    let foodGroup: RecipeIngredient["foodGroup"] = undefined;
    let namePart = line;

    if (groupMatch) {
      namePart = line.replace(groupMatch[0], "").trim();
      const normalizedGroup = normalizeFoodGroupKey(groupMatch[1]);
      const mapped = FOOD_GROUP_MAP[normalizedGroup];
      if (mapped) {
        foodGroup = mapped as RecipeIngredient["foodGroup"];
      } else {
        warnings.push(`Grupo de alimento no reconocido: "${groupMatch[1]}" en "${line}"`);
      }
    }

    const UNITS = "g|ml|kg|l|u|un|unidad|unidades|taza|tazas|cucharada|cucharadas|cucharadita|cucharaditas|cdas?|cdta|pizca|pizcas|rebanada|rebanadas|diente|dientes|hoja|hojas|ramita|ramitas|trozo|trozos|rodaja|rodajas";
    const dashMatch = namePart.match(new RegExp(`^(.+?)\\s*[-–]\\s*(\\d+(?:[.,]\\d+)?)\\s*(${UNITS})\\b`, "i"));
    if (dashMatch) {
      result.push({
        name: dashMatch[1].trim(),
        quantity: parseFloat(dashMatch[2].replace(",", ".")),
        unit: dashMatch[3].toLowerCase(),
        foodGroup,
      });
    } else {
      const qtyFirst = namePart.match(new RegExp(`^(\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔])\\s*(${UNITS})\\s+(?:de\\s+)?(.+)`, "i"));
      if (qtyFirst) {
        const rawQty = qtyFirst[1];
        const qty = rawQty === "½" ? 0.5 : rawQty === "¼" ? 0.25 : rawQty === "¾" ? 0.75 :
                    rawQty === "⅓" ? 0.33 : rawQty === "⅔" ? 0.67 : parseFloat(rawQty.replace(",", "."));
        result.push({
          name: qtyFirst[3].trim(),
          quantity: qty,
          unit: qtyFirst[2].toLowerCase(),
          foodGroup,
        });
      } else {
        const simpleG = namePart.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNITS})\\s+(.+)`, "i"));
        if (simpleG) {
          result.push({
            name: simpleG[3].trim(),
            quantity: parseFloat(simpleG[1].replace(",", ".")),
            unit: simpleG[2].toLowerCase(),
            foodGroup,
          });
        } else {
          result.push({
            name: namePart.trim(),
            quantity: 0,
            unit: "u",
            foodGroup,
          });
          if (!groupMatch) {
            warnings.push(`Ingrediente sin cantidad/unidad reconocida: "${line}"`);
          }
        }
      }
    }
  }
  return { ingredients: result, normalized };
}

function parseLocalReplacements(val: string | undefined, country: string): RecipeLocalReplacement[] {
  if (!val || !val.trim()) return [];
  const parts = val.split(/[;\n]|(?:\.\s+)/).map((s) => s.trim()).filter(Boolean);
  return parts.map((p) => {
    const arrowMatch = p.match(/(.+?)\s*(?:→|->|=>|por)\s+(.+)/i);
    if (arrowMatch) {
      return { ingredient: arrowMatch[1].trim(), replacement: arrowMatch[2].trim(), country };
    }
    return { ingredient: p, replacement: p, country };
  });
}

const COUNTRY_SYNONYMS: Record<string, string> = {};
for (const c of COUNTRY_OPTIONS) {
  COUNTRY_SYNONYMS[c.code.toLowerCase()] = c.code;
  COUNTRY_SYNONYMS[c.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")] = c.code;
}
COUNTRY_SYNONYMS["argentina"] = "AR";
COUNTRY_SYNONYMS["paraguay"] = "PY";
COUNTRY_SYNONYMS["uruguay"] = "UY";
COUNTRY_SYNONYMS["chile"] = "CL";
COUNTRY_SYNONYMS["brasil"] = "BR";
COUNTRY_SYNONYMS["brazil"] = "BR";
COUNTRY_SYNONYMS["peru"] = "PE";
COUNTRY_SYNONYMS["colombia"] = "CO";
COUNTRY_SYNONYMS["ecuador"] = "EC";
COUNTRY_SYNONYMS["venezuela"] = "VE";
COUNTRY_SYNONYMS["bolivia"] = "BO";
COUNTRY_SYNONYMS["mexico"] = "MX";
COUNTRY_SYNONYMS["espana"] = "ES";
COUNTRY_SYNONYMS["spain"] = "ES";
COUNTRY_SYNONYMS["estados unidos"] = "US";
COUNTRY_SYNONYMS["eeuu"] = "US";
COUNTRY_SYNONYMS["usa"] = "US";
COUNTRY_SYNONYMS["global"] = "GLOBAL";

function parseCountryCode(raw: string | undefined | null): string | null {
  if (!raw || !raw.trim()) return null;
  const normalized = raw.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return COUNTRY_SYNONYMS[normalized] || null;
}

export function parseCsvBatch(csvText: string, country: string): CsvImportResult {
  const globalWarnings: string[] = [];
  const globalErrors: string[] = [];

  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h: string) => {
      const norm = normalizeHeader(h);
      return resolveHeader(norm);
    },
  });

  if (parsed.errors.length > 0) {
    for (const e of parsed.errors) {
      globalErrors.push(`CSV parse error row ${e.row}: ${e.message}`);
    }
  }

  const data = parsed.data as Record<string, string>[];

  if (data.length !== 8) {
    globalWarnings.push(`Se esperaban exactamente 8 filas, se encontraron ${data.length}.`);
  }

  const allHeaders = parsed.meta?.fields || (data.length > 0 ? Object.keys(data[0]) : []);
  const hasPaisColumn = allHeaders.some((h: string) => resolveHeader(normalizeHeader(h)) === "pais");
  const hasMacroColumn = allHeaders.some((h: string) => resolveHeader(normalizeHeader(h)) === "tipo_macro");
  const isV2 = hasPaisColumn;

  if (isV2) {
    globalWarnings.push("Formato V2 detectado: País y Tipo de Macros se leen por fila.");
  }

  const slotCounts: Record<string, number> = { desayuno: 0, merienda: 0, almuerzo: 0, cena: 0 };

  const rows: CsvRowResult[] = data.map((row, idx) => {
    const warnings: string[] = [];
    const errors: string[] = [];
    let nutritionIncomplete = false;
    let microsIncomplete = false;

    const keys = Object.keys(row);
    const get = (pattern: string): string | undefined => {
      let found = keys.find((k) => k === pattern);
      if (!found) {
        found = keys.find((k) => {
          const nk = resolveHeader(normalizeHeader(k));
          return nk === pattern;
        });
      }
      if (!found) {
        found = keys.find((k) => k.startsWith(pattern) || k.endsWith(pattern));
      }
      return found ? row[found]?.toString() : undefined;
    };

    const title = get("nombre")?.trim() || `Receta Fila ${idx + 1}`;
    const tipo = get("tipo") || "";
    const mealSlot = parseMealSlot(tipo);

    if (!mealSlot) {
      warnings.push(`Tipo "${tipo}" no reconocido como slot de comida`);
    } else {
      slotCounts[mealSlot] = (slotCounts[mealSlot] || 0) + 1;
    }

    const kcalR = parseNumber(get("kcal"));
    const protR = parseNumber(get("proteina_g"));
    const carbsR = parseNumber(get("carbos_g"));
    const fatR = parseNumber(get("grasas_g"));
    const fiberR = parseNumber(get("fibra_g"));

    if (kcalR.empty || protR.empty || carbsR.empty || fatR.empty || fiberR.empty) {
      nutritionIncomplete = true;
      const missing: string[] = [];
      if (kcalR.empty) missing.push("Kcal");
      if (protR.empty) missing.push("Proteína");
      if (carbsR.empty) missing.push("Carbos");
      if (fatR.empty) missing.push("Grasas");
      if (fiberR.empty) missing.push("Fibra");
      warnings.push(`Macros faltantes: ${missing.join(", ")}`);
    }

    const microFields: { csvKey: string; schemaKey: keyof RecipeMicronutrients }[] = [
      { csvKey: "hierro_mg", schemaKey: "iron" },
      { csvKey: "calcio_mg", schemaKey: "calcium" },
      { csvKey: "potasio_mg", schemaKey: "potassium" },
      { csvKey: "magnesio_mg", schemaKey: "magnesium" },
      { csvKey: "zinc_mg", schemaKey: "zinc" },
      { csvKey: "sodio_mg", schemaKey: "sodium" },
      { csvKey: "vit_a_ui", schemaKey: "vitA" },
      { csvKey: "vit_c_mg", schemaKey: "vitC" },
      { csvKey: "vit_d_mcg", schemaKey: "vitD" },
      { csvKey: "vit_e_mg", schemaKey: "vitE" },
      { csvKey: "vit_k_mcg", schemaKey: "vitK" },
      { csvKey: "b1_mg", schemaKey: "vitB1" },
      { csvKey: "b2_mg", schemaKey: "vitB2" },
      { csvKey: "b3_mg", schemaKey: "vitB3" },
      { csvKey: "b6_mg", schemaKey: "vitB6" },
      { csvKey: "b12_mcg", schemaKey: "vitB12" },
      { csvKey: "folato_mcg", schemaKey: "folate" },
      { csvKey: "omega_3_g", schemaKey: "omega3" },
      { csvKey: "colesterol_mg", schemaKey: "cholesterol" },
    ];

    const micros: RecipeMicronutrients = { fiber: fiberR.value };
    const missingMicros: string[] = [];
    for (const mf of microFields) {
      const r = parseNumber(get(mf.csvKey));
      micros[mf.schemaKey] = r.value;
      if (r.empty) missingMicros.push(mf.csvKey);
    }
    if (missingMicros.length > 0) {
      microsIncomplete = true;
      warnings.push(`Micros faltantes (se asignó 0): ${missingMicros.length} campos`);
    }

    const tags: RecipeTags = {
      glutenFree: parseBool(get("sin_gluten")),
      lactoseFree: parseBool(get("sin_lactosa")),
      isFish: parseBool(get("es_pescado")),
      isSeafood: parseBool(get("es_marisco")),
      notForDiverticulosis: parseBool(get("no_apto_diverticulos")),
      pork: parseBool(get("contiene_cerdo")),
      isPollo: parseBool(get("es_pollo")),
      redMeat: parseBool(get("carne_roja")),
      legumes: parseBool(get("legumbres")),
      spicy: parseBool(get("picante")),
      isKosher: parseBool(get("es_kosher")),
    };

    const pathologyChecks: RecipePathologyChecks = {
      notForDiabetes2: parseBool(get("no_apta_para_diabetes_tipo2")),
      notForHypertension: parseBool(get("no_apta_para_hipertension")),
      notForCeliac: parseBool(get("no_apta_para_celiaquia")),
      notForLactoseIntolerance: parseBool(get("no_apta_para_intolerancia_lactosa")),
      notForGout: parseBool(get("no_apta_para_hiperuricemia_gota")),
    };

    const ingredientsRaw = get("ingredientes_grupo") || get("ingredientes");
    const { ingredients, normalized: ingredientsNormalized } = parseIngredients(ingredientsRaw, warnings);
    if (ingredientsNormalized) {
      warnings.push(`Ingredientes normalizados: se detectaron ${ingredients.length} ítems separados por comas`);
    }
    const steps = parseSteps(get("pasos"));
    const prepTimeMin = parsePrepTime(get("tiempo"));
    const difficulty = parseDifficulty(get("dificultad"));
    const batchCookingNotes = get("batch_cooking")?.trim() || "";

    let rowCountry = country;
    if (isV2) {
      const paisRaw = get("pais");
      const parsedCountry = parseCountryCode(paisRaw);
      if (!paisRaw || !paisRaw.trim()) {
        errors.push(`Columna "Pais" vacía o faltante (requerida en formato V2)`);
      } else if (!parsedCountry) {
        errors.push(`País "${paisRaw}" no reconocido. Valores válidos: AR, PY, UY, CL, BR, PE, CO, EC, VE, BO, MX, ES, US, GLOBAL`);
      } else {
        rowCountry = parsedCountry;
      }
    }

    const localReplacements = parseLocalReplacements(get("reemplazos"), rowCountry);

    const csvMacroType = get("tipo_macro");
    let macroType: string;
    if (csvMacroType && csvMacroType.trim()) {
      const parsedMacro = parseMacroType(csvMacroType.trim());
      if (parsedMacro) {
        macroType = parsedMacro;
      } else {
        warnings.push(`Tipo de macro "${csvMacroType}" no reconocido, se usará "Equilibrado"`);
        macroType = "BALANCED";
      }
    } else if (hasMacroColumn) {
      warnings.push(`Columna "Tipo de Macros" vacía, se usará "Equilibrado"`);
      macroType = "BALANCED";
    } else {
      macroType = determineMacroType(protR.value, carbsR.value, fatR.value);
    }

    const recipe: ParsedRecipe = errors.length > 0 ? null as any : {
      name: title,
      description: `Receta importada - ${tipo}`,
      calories: Math.round(kcalR.value),
      protein: Math.round(protR.value),
      carbs: Math.round(carbsR.value),
      fat: Math.round(fatR.value),
      macroType,
      ingredients,
      tags,
      micronutrients: micros,
      pathologyChecks,
      steps,
      prepTimeMin,
      difficulty,
      batchCookingNotes,
      localReplacements,
      mealSlot,
      country: rowCountry,
      servingGrams: 100,
      nutriSource: "CSV Import",
      dataComplete: !nutritionIncomplete && !microsIncomplete,
    };

    return {
      rowNumber: idx + 1,
      title,
      mealSlot,
      warnings,
      errors,
      nutritionIncomplete,
      microsIncomplete,
      ingredientsNormalized,
      recipe,
    };
  });

  if (slotCounts.desayuno !== 1) globalWarnings.push(`Desayunos: ${slotCounts.desayuno} (esperado: 1)`);
  if (slotCounts.merienda !== 1) globalWarnings.push(`Meriendas: ${slotCounts.merienda} (esperado: 1)`);
  if (slotCounts.almuerzo !== 3) globalWarnings.push(`Almuerzos: ${slotCounts.almuerzo} (esperado: 3)`);
  if (slotCounts.cena !== 3) globalWarnings.push(`Cenas: ${slotCounts.cena} (esperado: 3)`);

  return {
    rows,
    globalWarnings,
    globalErrors,
    totalRecipes: rows.length,
    validRecipes: rows.filter((r) => r.errors.length === 0).length,
  };
}

function determineMacroType(p: number, c: number, f: number): string {
  const total = p + c + f;
  if (total === 0) return "BALANCED";
  const pRatio = p / total;
  const cRatio = c / total;
  const fRatio = f / total;
  if (pRatio > 0.35) return "HIGH_PROTEIN";
  if (cRatio > 0.55) return "HIGH_CARB";
  if (fRatio > 0.40) return "HIGH_FAT";
  return "BALANCED";
}

const MACRO_TYPE_SYNONYMS: Record<string, MacroType> = {
  keto: "KETO",
  cetogenica: "KETO",
  cetogenico: "KETO",
  "low carb": "LOW_CARB",
  "low_carb": "LOW_CARB",
  "bajo en carbohidratos": "LOW_CARB",
  "bajo en carbos": "LOW_CARB",
  equilibrado: "BALANCED",
  balanced: "BALANCED",
  balanceado: "BALANCED",
  "high carb": "HIGH_CARB",
  "high_carb": "HIGH_CARB",
  "alto en carbohidratos": "HIGH_CARB",
  "alto en carbos": "HIGH_CARB",
  "high protein": "HIGH_PROTEIN",
  "high_protein": "HIGH_PROTEIN",
  "alto en proteina": "HIGH_PROTEIN",
  "alto en proteinas": "HIGH_PROTEIN",
  "high fat": "HIGH_FAT",
  "high_fat": "HIGH_FAT",
  "alto en grasas": "HIGH_FAT",
  "alto en grasa": "HIGH_FAT",
  "high fiber": "HIGH_FIBER",
  "high_fiber": "HIGH_FIBER",
  "alto en fibra": "HIGH_FIBER",
  mediterraneo: "MEDITERRANEAN",
  mediterranean: "MEDITERRANEAN",
  "dieta mediterranea": "MEDITERRANEAN",
  vegetariano: "VEGETARIAN",
  vegetarian: "VEGETARIAN",
  vegano: "VEGAN",
  vegan: "VEGAN",
};

function parseMacroType(raw: string): MacroType | null {
  const normalized = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if ((MACRO_TYPES as readonly string[]).includes(normalized.toUpperCase())) {
    return normalized.toUpperCase() as MacroType;
  }
  return MACRO_TYPE_SYNONYMS[normalized] || null;
}
