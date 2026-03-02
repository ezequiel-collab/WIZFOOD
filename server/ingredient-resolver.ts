import { normalizeIngredientName, splitCompoundIngredient, type RecipeIngredient } from "@shared/schema";
import { findIngredientByCanonical, findIngredientByAlias, upsertIngredientCatalog } from "./storage";

export async function resolveAndLinkIngredients(
  ingredients: RecipeIngredient[],
  opts?: { ownerNutritionistId?: string | null }
): Promise<RecipeIngredient[]> {
  const resolved: RecipeIngredient[] = [];

  for (const ing of ingredients) {
    if (!ing.name || !ing.name.trim()) {
      resolved.push(ing);
      continue;
    }

    if (ing.canonicalId) {
      resolved.push(ing);
      continue;
    }

    const { canonical, preparationTag } = normalizeIngredientName(ing.name);

    let catalogEntry = await findIngredientByCanonical(canonical);
    if (!catalogEntry) {
      catalogEntry = await findIngredientByAlias(ing.name.trim());
    }

    if (!catalogEntry) {
      catalogEntry = await upsertIngredientCatalog({
        canonicalName: canonical,
        aliases: canonical.toLowerCase() !== ing.name.trim().toLowerCase() ? [ing.name.trim()] : [],
        foodGroup: ing.foodGroup || undefined,
        ownerNutritionistId: opts?.ownerNutritionistId || null,
        isGlobal: !opts?.ownerNutritionistId,
      });
    } else {
      const rawLower = ing.name.trim().toLowerCase();
      const canonLower = catalogEntry.canonicalName.toLowerCase();
      const existingAliases = ((catalogEntry.aliases || []) as string[]).map(a => a.toLowerCase());
      if (rawLower !== canonLower && !existingAliases.includes(rawLower)) {
        await upsertIngredientCatalog({
          canonicalName: catalogEntry.canonicalName,
          aliases: [ing.name.trim()],
        });
      }
    }

    resolved.push({
      ...ing,
      canonicalId: catalogEntry.id,
      preparationTag: preparationTag || ing.preparationTag || undefined,
    });
  }

  return resolved;
}
