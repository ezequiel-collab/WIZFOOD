export interface FoodGroup {
  id: string;
  name: string; // e.g. "Proteínas", "Carbohidratos", "Grasas", "Verduras"
}

export interface Condition {
  id: string;
  name: string; // e.g. "Diabetes", "Hipertensión", "Celiaquía"
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  macros: {
    protein: number;
    carbs: number;
    fat: number;
    calories: number;
  };
  macroType: 'KETO' | 'LOW_CARB' | 'BALANCED' | 'HIGH_CARB';
  foodGroupIds: string[]; // checkboxes
  contraindicatedConditionIds: string[]; // checkboxes
  image?: string;
}

export const MOCK_FOOD_GROUPS: FoodGroup[] = [
  { id: 'fg1', name: 'Proteínas Magras' },
  { id: 'fg2', name: 'Carbohidratos Complejos' },
  { id: 'fg3', name: 'Grasas Saludables' },
  { id: 'fg4', name: 'Verduras Fibrosas' },
  { id: 'fg5', name: 'Lácteos' },
];

export const MOCK_CONDITIONS: Condition[] = [
  { id: 'c1', name: 'Diabetes Tipo 2' },
  { id: 'c2', name: 'Hipertensión' },
  { id: 'c3', name: 'Celiaquía' },
  { id: 'c4', name: 'Intolerancia a la lactosa' },
];

export const MOCK_RECIPES: Recipe[] = [
  {
    id: 'r1',
    name: 'Pollo a la plancha con brócoli',
    description: 'Pechuga de pollo con brócoli al vapor',
    macros: { protein: 40, carbs: 10, fat: 5, calories: 250 },
    macroType: 'LOW_CARB',
    foodGroupIds: ['fg1', 'fg4'],
    contraindicatedConditionIds: [],
    image: 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&q=80&w=600'
  },
  {
    id: 'r2',
    name: 'Salmón con aguacate',
    description: 'Salmón al horno con ensalada de aguacate',
    macros: { protein: 30, carbs: 5, fat: 25, calories: 350 },
    macroType: 'KETO',
    foodGroupIds: ['fg1', 'fg3', 'fg4'],
    contraindicatedConditionIds: [],
    image: 'https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&q=80&w=600'
  },
  {
    id: 'r3',
    name: 'Avena con leche y frutas',
    description: 'Bowl de avena cocida',
    macros: { protein: 10, carbs: 60, fat: 5, calories: 320 },
    macroType: 'HIGH_CARB',
    foodGroupIds: ['fg2', 'fg5'],
    contraindicatedConditionIds: ['c1', 'c4'], // Diabetes e Intolerancia lactosa
    image: 'https://images.unsplash.com/photo-1517673132405-a56a62b18caf?auto=format&fit=crop&q=80&w=600'
  },
  {
    id: 'r4',
    name: 'Tostada integral con huevo',
    description: 'Pan integral con huevo revuelto',
    macros: { protein: 15, carbs: 30, fat: 10, calories: 270 },
    macroType: 'BALANCED',
    foodGroupIds: ['fg1', 'fg2'],
    contraindicatedConditionIds: ['c3'], // Celiaquía
  },
  // Adding more recipes to ensure we have enough to generate 7-day plans
  {
    id: 'r5',
    name: 'Ensalada de Atún',
    description: 'Atún con espinaca y aceite de oliva',
    macros: { protein: 25, carbs: 5, fat: 15, calories: 250 },
    macroType: 'KETO',
    foodGroupIds: ['fg1', 'fg3', 'fg4'],
    contraindicatedConditionIds: [],
  },
  {
    id: 'r6',
    name: 'Arroz con Carne',
    description: 'Arroz blanco con carne picada magra',
    macros: { protein: 35, carbs: 50, fat: 10, calories: 430 },
    macroType: 'BALANCED',
    foodGroupIds: ['fg1', 'fg2'],
    contraindicatedConditionIds: [],
  },
  {
    id: 'r7',
    name: 'Batido de Proteína',
    description: 'Proteína whey con agua y almendras',
    macros: { protein: 30, carbs: 5, fat: 10, calories: 210 },
    macroType: 'LOW_CARB',
    foodGroupIds: ['fg1', 'fg3'],
    contraindicatedConditionIds: [],
  }
];

export interface UserProfile {
  age: number;
  sex: 'M' | 'F' | 'OTHER';
  height: number;
  weight: number;
  activityLevel: 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'ACTIVE' | 'VERY_ACTIVE';
  goal: 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_MUSCLE';
  dietStyle: 'ANY' | 'VEGAN' | 'VEGETARIAN' | 'PALEO';
  macroType: 'KETO' | 'LOW_CARB' | 'BALANCED' | 'HIGH_CARB';
  restrictions: string[];
  allergies: string[];
  conditions: string[]; // references MOCK_CONDITIONS
}
