import type {
  AiAgentPayload,
  AiAgentReply,
  AiPizzeriaOption,
  EventConstraints,
  OrderBreakdownLine,
} from "@/context/PlanningContext";

import {
  DEFAULT_VENUE,
  type FoodOptionId,
  formatFoodSelection,
  MENU,
  type MenuItem,
  SHOPS,
  VENDOR_DATA_STATUS,
  type VendorShop,
} from "./vendors";

export type PizzaRequirements = {
  slicesPerPerson: number;
  idealTotalSlices: number;
  idealPizzaCount: number;
  veganGuests: number;
  vegetarianGuests: number;
  glutenFreeGuests: number;
  halalGuests: number;
  nutFreeGuests: number;
  customDietary: { name: string; count: number }[];
  standardGuests: number;
};

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)) * 100) / 100;
}

export function estimateEtaMinutes(distanceKm: number): number {
  return Math.min(60, Math.max(12, Math.round(12 + distanceKm * 2.6)));
}

export function calculatePizzaRequirements(
  constraints: EventConstraints,
): PizzaRequirements {
  const guests = Math.max(0, Math.round(constraints.guestCount));
  const rawSlices = 3 * constraints.ageFactor * constraints.durationFactor;
  const slicesPerPerson = Math.min(4.5, Math.max(2, rawSlices));
  const idealTotalSlices = Math.ceil(guests * slicesPerPerson);
  const idealPizzaCount = Math.max(1, Math.ceil(idealTotalSlices / 8));

  const active = constraints.dietary.filter((d) => d.active && d.count > 0);
  let veganGuests = 0;
  let vegetarianGuests = 0;
  let glutenFreeGuests = 0;
  let halalGuests = 0;
  let nutFreeGuests = 0;
  const customDietary: { name: string; count: number }[] = [];

  for (const tag of active) {
    const lower = tag.name.trim().toLowerCase();
    if (lower.includes("vegan")) {
      veganGuests += tag.count;
    } else if (lower.includes("vegetarian") || lower === "veggie") {
      vegetarianGuests += tag.count;
    } else if (lower.includes("gluten") || lower === "gf") {
      glutenFreeGuests += tag.count;
    } else if (lower.includes("halal")) {
      halalGuests += tag.count;
    } else if (lower.includes("nut")) {
      nutFreeGuests += tag.count;
    } else {
      customDietary.push({ name: tag.name.trim(), count: tag.count });
    }
  }

  const specialCount =
    veganGuests +
    vegetarianGuests +
    glutenFreeGuests +
    halalGuests +
    nutFreeGuests +
    customDietary.reduce((sum, item) => sum + item.count, 0);
  const standardGuests = Math.max(0, guests - specialCount);

  return {
    slicesPerPerson: Math.round(slicesPerPerson * 10) / 10,
    idealTotalSlices,
    idealPizzaCount,
    veganGuests,
    vegetarianGuests,
    glutenFreeGuests,
    halalGuests,
    nutFreeGuests,
    customDietary,
    standardGuests,
  };
}

export function checkAllergyWarning(
  constraints: EventConstraints,
): string | null {
  const active = constraints.dietary.filter((d) => d.active && d.count > 0);
  const sensitive = active.filter((tag) => {
    const lower = tag.name.toLowerCase();
    return (
      lower.includes("gluten") ||
      lower === "gf" ||
      lower.includes("nut") ||
      /allerg|celiac|coeliac|dairy|shellfish|intoleran/i.test(lower)
    );
  });

  if (sensitive.length === 0) return null;

  const summary = sensitive.map((d) => `${d.count} ${d.name}`).join(", ");
  return `Allergy check (${summary}): confirm separate prep surfaces, clean cutters, and sealed boxes with the shop before ordering.`;
}

function cheapestItem(
  items: MenuItem[],
  type: MenuItem["dietaryType"],
): MenuItem | null {
  const matches = items
    .filter((m) => m.dietaryType === type)
    .sort((a, b) => a.price - b.price);
  return matches[0] ?? null;
}

function inferFoodCategoriesFromNotes(
  notes: string,
): Exclude<FoodOptionId, "any">[] {
  const lower = notes.toLowerCase();
  const matched: Exclude<FoodOptionId, "any">[] = [];
  if (
    /\b(?:sandwich|sandwiches|wrap|wraps|focaccia|baguette|sub|rolls?)\b/.test(
      lower,
    )
  ) {
    matched.push("sandwiches");
  }
  if (/\b(?:salad|salads|bowl|bowls|poke|grain)\b/.test(lower)) {
    matched.push("bowls");
  }
  if (
    /\b(?:asian|noodle|noodles|rice|sushi|bento|dumpling|dumplings|gyoza|thai|vietnamese|banh\s*mi|indian|curry|curries|teriyaki|pad\s*thai)\b/.test(
      lower,
    )
  ) {
    matched.push("asian");
  }
  if (
    /\b(?:bbq|barbecue|burger|burgers|slider|sliders|grill|grilled|smoked)\b/.test(
      lower,
    )
  ) {
    matched.push("bbq");
  }
  if (/\b(?:pizza|pizzeria|pizzas|margherita|pepperoni)\b/.test(lower)) {
    matched.push("pizza");
  }
  if (
    /\b(?:mexican|taco|tacos|burrito|burritos|quesadilla|fajita|nacho|nachos)\b/.test(
      lower,
    )
  ) {
    matched.push("mexican");
  }
  if (
    /\b(?:grazing|mezze|pastry|pastries|morning\s*tea|afternoon\s*tea|cheese|canape|canapes|finger\s*food)\b/.test(
      lower,
    )
  ) {
    matched.push("grazing");
  }
  return matched;
}

function resolveCandidateShops(constraints: EventConstraints): VendorShop[] {
  const rawTypes = (constraints.foodTypes ?? []).filter((t) => t !== "any");
  const hasAny = (constraints.foodTypes ?? []).includes("any");
  const notes = (constraints.foodNotes ?? "").trim();

  if (rawTypes.length > 0) {
    const filtered = SHOPS.filter((s) => rawTypes.includes(s.foodType));
    if (filtered.length > 0) return filtered;
  }

  if (notes && (!hasAny || rawTypes.length === 0)) {
    const inferred = inferFoodCategoriesFromNotes(notes);
    if (inferred.length > 0) {
      const filtered = SHOPS.filter((s) => inferred.includes(s.foodType));
      if (filtered.length > 0) return filtered;
    }
  }

  return SHOPS;
}

type EvaluatedShop = {
  shop: VendorShop;
  option: AiPizzeriaOption;
  score: number;
  hasAllDiets: boolean;
  underBudget: boolean;
  idealUnits: number;
};

function computeIdealUnits(
  shop: VendorShop,
  req: PizzaRequirements,
  constraints: EventConstraints,
  bufferMultiplier: number,
): number {
  const guests = Math.max(1, Math.round(constraints.guestCount));
  if (shop.foodType === "pizza") {
    if (bufferMultiplier === 1) return req.idealPizzaCount;
    return Math.max(
      1,
      bufferMultiplier > 1
        ? Math.max(
            req.idealPizzaCount + 1,
            Math.round(req.idealPizzaCount * bufferMultiplier),
          )
        : Math.round(req.idealPizzaCount * bufferMultiplier),
    );
  }
  const factor =
    Math.max(0.75, constraints.ageFactor * constraints.durationFactor) *
    bufferMultiplier;
  return Math.max(1, Math.ceil((guests * factor) / shop.servesPerUnit));
}

function evaluateShop(
  shop: VendorShop,
  req: PizzaRequirements,
  constraints: EventConstraints,
  coords: { latitude: number; longitude: number },
  bufferMultiplier: number,
): EvaluatedShop {
  const shopMenu = MENU.filter((m) => m.shopId === shop.shopId);
  const distanceKm = calculateDistanceKm(
    coords.latitude,
    coords.longitude,
    shop.latitude,
    shop.longitude,
  );
  const etaMinutes = estimateEtaMinutes(distanceKm);
  const idealUnits = computeIdealUnits(
    shop,
    req,
    constraints,
    bufferMultiplier,
  );

  const veganItem = cheapestItem(shopMenu, "vegan");
  const vegItem = cheapestItem(shopMenu, "vegetarian");
  const nonVegItem = cheapestItem(shopMenu, "non_vegetarian") ?? vegItem;

  const warnings: string[] = [];
  let hasAllDiets = true;
  const orderLines: OrderBreakdownLine[] = [];

  const unitsForGuests = (count: number) => {
    if (shop.foodType === "pizza") {
      return Math.max(1, Math.ceil((count * req.slicesPerPerson) / 8));
    }
    const factor =
      Math.max(0.75, constraints.ageFactor * constraints.durationFactor) *
      bufferMultiplier;
    return Math.max(1, Math.ceil((count * factor) / shop.servesPerUnit));
  };

  if (req.veganGuests > 0) {
    const qty = unitsForGuests(req.veganGuests);
    const chosen = veganItem ?? vegItem ?? shopMenu[0];
    if (!veganItem) {
      hasAllDiets = false;
      warnings.push(
        "No dedicated vegan option on menu. Vegetarian item substituted; confirm vegan prep with the shop.",
      );
    }
    if (chosen) {
      orderLines.push({
        label: veganItem
          ? `${chosen.itemName} (Vegan)`
          : `${chosen.itemName} (confirm vegan)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: "vegan",
      });
    }
  }

  if (req.vegetarianGuests > 0) {
    const qty = unitsForGuests(req.vegetarianGuests);
    const chosen = vegItem ?? veganItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.itemName} (Vegetarian)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: "vegetarian",
      });
    }
  }

  if (req.glutenFreeGuests > 0) {
    const qty = unitsForGuests(req.glutenFreeGuests);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    const gfSurcharge =
      shop.foodType === "pizza" ? 3 : shop.servesPerUnit >= 4 ? 6 : 2;
    if (chosen) {
      const unitPrice = chosen.price + gfSurcharge;
      orderLines.push({
        label: `${chosen.itemName} (Gluten-free)`,
        quantity: qty,
        unitPriceAud: unitPrice,
        totalAud: qty * unitPrice,
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: "gluten-free",
      });
    }
  }

  if (req.halalGuests > 0) {
    const qty = unitsForGuests(req.halalGuests);
    const chosen = nonVegItem ?? vegItem ?? shopMenu[0];
    if (!shop.supportsHalal) {
      hasAllDiets = false;
      warnings.push(
        "Halal meat is not confirmed at this shop. Vegetarian items substituted; confirm prep before ordering.",
      );
    }
    if (chosen) {
      orderLines.push({
        label: shop.supportsHalal
          ? `${chosen.itemName} (Halal)`
          : `${vegItem?.itemName ?? chosen.itemName} (Halal, vegetarian)`,
        quantity: qty,
        unitPriceAud: shop.supportsHalal
          ? chosen.price
          : (vegItem?.price ?? chosen.price),
        totalAud:
          qty *
          (shop.supportsHalal
            ? chosen.price
            : (vegItem?.price ?? chosen.price)),
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: "halal",
      });
    }
  }

  if (req.nutFreeGuests > 0) {
    const qty = unitsForGuests(req.nutFreeGuests);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.itemName} (Nut-free sealed)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: "nut-free",
      });
    }
  }

  for (const custom of req.customDietary) {
    const qty = unitsForGuests(custom.count);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.itemName} (${custom.name})`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: chosen.slices ? qty * chosen.slices : undefined,
        dietaryType: custom.name.toLowerCase(),
      });
    }
  }

  const allocatedUnits = orderLines.reduce((sum, l) => sum + l.quantity, 0);
  const remainingUnits = Math.max(0, idealUnits - allocatedUnits);
  if (remainingUnits > 0) {
    const stdChoice = nonVegItem ?? vegItem ?? shopMenu[0];
    if (stdChoice) {
      orderLines.push({
        label: `${stdChoice.itemName} (Standard)`,
        quantity: remainingUnits,
        unitPriceAud: stdChoice.price,
        totalAud: remainingUnits * stdChoice.price,
        slices: stdChoice.slices
          ? remainingUnits * stdChoice.slices
          : undefined,
        dietaryType: "standard",
      });
    }
  }

  orderLines.push({
    label: "Delivery and labelled boxes",
    quantity: 1,
    unitPriceAud: shop.deliveryFee,
    totalAud: shop.deliveryFee,
    muted: true,
  });

  const estimatedCostAud = orderLines.reduce((sum, l) => sum + l.totalAud, 0);
  const budget = Math.max(0, constraints.budget);
  const underBudget = budget > 0 && estimatedCostAud <= budget;

  let score = 0;
  if (budget > 0) {
    const delta = budget - estimatedCostAud;
    score +=
      delta >= 0
        ? 45 + Math.min(delta / Math.max(budget, 1), 1) * 15
        : -25 - Math.min(Math.abs(delta) / Math.max(budget, 1), 1) * 20;
  }
  if (hasAllDiets) score += 25;
  else score -= 15;
  score += Math.max(0, 25 - distanceKm * 2.5);
  score += (shop.rating - 4.0) * 12;

  const whyParts: string[] = [];
  if (
    hasAllDiets &&
    req.veganGuests + req.glutenFreeGuests + req.halalGuests > 0
  ) {
    whyParts.push(`${shop.cuisineLabel} · covers all dietary requests`);
  } else {
    whyParts.push(`${shop.cuisineLabel} · rated ${shop.rating.toFixed(1)}/5`);
  }
  whyParts.push(`${distanceKm.toFixed(1)} km (${etaMinutes} min est.)`);
  whyParts.push(`$${shop.deliveryFee} delivery`);

  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${shop.shopName} ${shop.address}`,
  )}`;

  const option: AiPizzeriaOption = {
    id: `engine-${shop.shopId.toLowerCase()}`,
    name: shop.shopName,
    cuisine: shop.cuisineLabel,
    unitLabel: shop.unitPlural,
    address: shop.address,
    why: whyParts.join(" · "),
    link: mapsLink,
    estimatedCostAud,
    etaMinutes,
    phone: shop.phone,
    cutoffNote: shop.cutoffNote,
    distanceKm,
    rating: shop.rating,
    deliveryFeeAud: shop.deliveryFee,
    orderLines,
    warnings,
    dataStatus: VENDOR_DATA_STATUS,
  };

  return { shop, option, score, hasAllDiets, underBudget, idealUnits };
}

export type EngineFeedbackOptions = {
  feedback?: string;
  feedbackHistory?: string[];
  previousReply?: AiAgentReply | null;
};

function parseFeedbackDirectives(
  allFeedback: string[],
  previousReply?: AiAgentReply | null,
) {
  let priority: "balanced" | "cost" | "eta" | "rating" = "balanced";
  let bufferMultiplier = 1.0;
  const excludedShopIds = new Set<string>();
  const extraDietGuests = {
    vegan: 0,
    vegetarian: 0,
    glutenFree: 0,
    halal: 0,
    nutFree: 0,
  };
  const appliedLabels: string[] = [];

  for (const raw of allFeedback) {
    const lower = raw.toLowerCase();

    if (
      /\b(?:cheap|cheaper|budget|lower cost|save|less expensive|affordable)\b/.test(
        lower,
      )
    ) {
      priority = "cost";
      appliedLabels.push("Lowest cost first");
    } else if (
      /\b(?:fast|faster|quick|quicker|nearest|closest|eta|sooner)\b/.test(lower)
    ) {
      priority = "eta";
      appliedLabels.push("Fastest delivery first");
    } else if (/\b(?:rating|quality|best rated|top rated)\b/.test(lower)) {
      priority = "rating";
      appliedLabels.push("Highest rated first");
    }

    if (
      /\b(?:more food|extra|buffer|bigger|hungrier|more pizza)\b/.test(lower)
    ) {
      bufferMultiplier = Math.min(2.0, bufferMultiplier + 0.2);
      appliedLabels.push("+20% extra food");
    } else if (/\b(?:less food|fewer|smaller|lighter|reduce)\b/.test(lower)) {
      bufferMultiplier = Math.max(0.65, bufferMultiplier - 0.15);
      appliedLabels.push("-15% less food");
    }

    const dietBoostRegex =
      /(?:add|more|\+|extra)\s*(?:(\d+)\s*)?(vegan|vegetarian|gluten[- ]?free|gf|halal|nut[- ]?free)/gi;
    for (const m of lower.matchAll(dietBoostRegex)) {
      const amt = Math.max(1, Number(m[1] ?? 3));
      const kind = m[2];
      if (kind.includes("vegan")) {
        extraDietGuests.vegan += amt;
        appliedLabels.push(`+${amt} vegan`);
      } else if (kind.includes("vegetarian")) {
        extraDietGuests.vegetarian += amt;
        appliedLabels.push(`+${amt} vegetarian`);
      } else if (kind.includes("gluten") || kind === "gf") {
        extraDietGuests.glutenFree += amt;
        appliedLabels.push(`+${amt} gluten-free`);
      } else if (kind.includes("halal")) {
        extraDietGuests.halal += amt;
        appliedLabels.push(`+${amt} halal`);
      } else if (kind.includes("nut")) {
        extraDietGuests.nutFree += amt;
        appliedLabels.push(`+${amt} nut-free`);
      }
    }

    if (/\b(?:avoid|exclude|skip|remove|not|don'?t use)\b/.test(lower)) {
      const shopLetters: Record<string, string> = {
        S01: "shop a",
        S02: "shop b",
        S03: "shop c",
        S04: "shop d",
        S05: "shop e",
      };
      for (const shop of SHOPS) {
        const shortName = shop.shopName.toLowerCase();
        const letter = shopLetters[shop.shopId] ?? "";
        const skipWords = new Set(["perth", "south", "west", "east", "mount"]);
        if (
          (letter && lower.includes(letter)) ||
          shortName
            .split(/[\s.&]+/)
            .some(
              (word) =>
                word.length > 3 && !skipWords.has(word) && lower.includes(word),
            )
        ) {
          excludedShopIds.add(shop.shopId);
          appliedLabels.push(`Skipped ${shop.shopName}`);
        }
      }
    }

    if (
      /\b(?:swap|different vendor|other vendor|alternative|next option)\b/.test(
        lower,
      )
    ) {
      const prevTop = previousReply?.pizzerias?.[0];
      if (prevTop?.id.startsWith("engine-")) {
        const sid = prevTop.id.replace("engine-", "").toUpperCase();
        excludedShopIds.add(sid);
        appliedLabels.push(`Swapped out ${prevTop.name}`);
      }
    }
  }

  return {
    priority,
    bufferMultiplier,
    excludedShopIds,
    extraDietGuests,
    appliedLabels: Array.from(new Set(appliedLabels)),
  };
}

export function runPlanningEngine(
  payload: AiAgentPayload,
  coords: { latitude: number; longitude: number } = DEFAULT_VENUE,
  options?: EngineFeedbackOptions,
): AiAgentReply {
  const allFeedback = [
    ...(options?.feedbackHistory ?? payload.feedbackHistory ?? []),
    ...(options?.feedback ? [options.feedback] : []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const directives = parseFeedbackDirectives(
    allFeedback,
    options?.previousReply,
  );

  const baseReq = calculatePizzaRequirements(payload);
  const req: PizzaRequirements = {
    ...baseReq,
    veganGuests: baseReq.veganGuests + directives.extraDietGuests.vegan,
    vegetarianGuests:
      baseReq.vegetarianGuests + directives.extraDietGuests.vegetarian,
    glutenFreeGuests:
      baseReq.glutenFreeGuests + directives.extraDietGuests.glutenFree,
    halalGuests: baseReq.halalGuests + directives.extraDietGuests.halal,
    nutFreeGuests: baseReq.nutFreeGuests + directives.extraDietGuests.nutFree,
  };

  const categoryShops = resolveCandidateShops(payload);
  const eligibleShops = categoryShops.filter(
    (s) => !directives.excludedShopIds.has(s.shopId),
  );
  const shopsPool =
    eligibleShops.length >= 2
      ? eligibleShops
      : eligibleShops.length >= 1
        ? eligibleShops
        : categoryShops;

  const evaluated = shopsPool.map((shop) =>
    evaluateShop(shop, req, payload, coords, directives.bufferMultiplier),
  );

  const byScore = [...evaluated].sort((a, b) => {
    if (directives.priority === "cost") {
      return (
        (a.option.estimatedCostAud ?? Infinity) -
        (b.option.estimatedCostAud ?? Infinity)
      );
    }
    if (directives.priority === "eta") {
      return (
        (a.option.etaMinutes ?? Infinity) - (b.option.etaMinutes ?? Infinity)
      );
    }
    if (directives.priority === "rating") {
      return b.shop.rating - a.shop.rating;
    }
    return b.score - a.score;
  });
  const byCost = [...evaluated].sort(
    (a, b) =>
      (a.option.estimatedCostAud ?? Infinity) -
      (b.option.estimatedCostAud ?? Infinity),
  );

  const optionA = byScore[0];
  const optionB =
    directives.priority === "cost"
      ? (byScore[1] ?? byScore[0])
      : (byCost.find((e) => e.shop.shopId !== optionA?.shop.shopId) ??
        byScore[1] ??
        byScore[0]);

  const unitLabel = optionA?.shop.unitPlural ?? "items";
  const idealUnits = optionA?.idealUnits ?? req.idealPizzaCount;

  const cheapest = byCost[0];
  const cheapestCost = cheapest?.option.estimatedCostAud ?? 0;
  const budget = Math.max(0, payload.budget);
  const underBudgetCount = evaluated.filter((e) => e.underBudget).length;
  const budgetRealistic = budget >= cheapestCost && cheapestCost > 0;

  let affordableUnits = idealUnits;
  if (!budgetRealistic && cheapest) {
    const foodBudget = Math.max(0, budget - cheapest.shop.deliveryFee);
    const shopMenu = MENU.filter((m) => m.shopId === cheapest.shop.shopId);
    const avgPrice =
      shopMenu.length > 0
        ? shopMenu.reduce((sum, m) => sum + m.price, 0) / shopMenu.length
        : 15;
    affordableUnits = Math.max(0, Math.floor(foodBudget / avgPrice));
  }

  const itemCount = budgetRealistic ? idealUnits : affordableUnits;
  const smallGroupNote =
    payload.guestCount > 0 && payload.guestCount < 10 ? " (small group)" : "";
  const foodSelection = formatFoodSelection(
    payload.foodTypes,
    payload.foodNotes,
  );
  const foodSuffix = foodSelection ? ` (${foodSelection})` : "";

  const budgetNote = budgetRealistic
    ? `$${budget.toLocaleString()} covers ${idealUnits} ${unitLabel}${smallGroupNote}${foodSuffix} (${underBudgetCount} of ${evaluated.length} local shops fit your budget).`
    : `Budget of $${budget.toLocaleString()} is below the lowest estimate ($${cheapestCost} for ${idealUnits} ${unitLabel}). At this budget, you can order about ${affordableUnits} ${unitLabel} before delivery.`;

  const topIds = new Set(
    [optionA?.shop.shopId, optionB?.shop.shopId].filter(Boolean),
  );
  const otherVendors = byScore
    .filter((e) => !topIds.has(e.shop.shopId))
    .map((e) => e.option);

  const pizzerias = [optionA?.option, optionB?.option].filter(
    (p, idx, arr): p is AiPizzeriaOption =>
      Boolean(p) && arr.findIndex((x) => x?.id === p?.id) === idx,
  );

  const formatVendorText = (idx: number, p: AiPizzeriaOption) =>
    [
      `Option ${idx}:`,
      `- Name: ${p.name}`,
      p.cuisine ? `- Cuisine: ${p.cuisine}` : null,
      `- Address: ${p.address}`,
      `- Why it fits: ${p.why}`,
      `- Estimated cost AUD: ${p.estimatedCostAud ?? 0}`,
      `- ETA minutes: ${p.etaMinutes ?? 0}`,
      `- Link: ${p.link}`,
    ]
      .filter(Boolean)
      .join("\n");

  const reply = [
    `Budget check: ${budgetRealistic ? "realistic" : "not realistic"}`,
    `Ideal quantity (${unitLabel}): ${idealUnits}`,
    `Order quantity (${unitLabel}): ${itemCount}`,
    `Budget note: ${budgetNote}`,
    "",
    pizzerias[0] ? formatVendorText(1, pizzerias[0]) : "",
    "",
    pizzerias[1] ? formatVendorText(2, pizzerias[1]) : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    reply,
    model: "Sample Perth caterers",
    provider: "CaterWise",
    prompt: "Local planner",
    createdAt: new Date().toISOString(),
    pizzaCount: itemCount,
    idealPizzaCount: idealUnits,
    itemCount,
    idealItemCount: idealUnits,
    itemUnit: unitLabel,
    budgetRealistic,
    budgetNote,
    pizzerias,
    source: "engine",
    otherVendors,
    allergyWarning: checkAllergyWarning(payload),
    appliedFeedback: directives.appliedLabels,
    feedbackHistory: allFeedback,
  };
}

export function buildOrderBreakdown(
  vendor: AiPizzeriaOption,
  constraints: EventConstraints,
  itemCount: number | null,
): {
  lines: OrderBreakdownLine[];
  totalItems: number;
  totalPizzas: number;
  totalSlices: number;
  unitLabel: string;
  totalCost: number;
} {
  if (vendor.orderLines && vendor.orderLines.length > 0) {
    const itemLines = vendor.orderLines.filter((l) => !l.muted);
    const totalItems = itemLines.reduce((sum, l) => sum + l.quantity, 0);
    const totalSlices = itemLines.reduce((sum, l) => sum + (l.slices ?? 0), 0);
    const unitLabel =
      vendor.unitLabel ?? (totalSlices > 0 ? "pizzas" : "items");
    const totalCost = vendor.orderLines.reduce((sum, l) => sum + l.totalAud, 0);
    return {
      lines: vendor.orderLines,
      totalItems,
      totalPizzas: totalItems,
      totalSlices,
      unitLabel,
      totalCost,
    };
  }

  const req = calculatePizzaRequirements(constraints);
  const unitLabel = vendor.unitLabel ?? "items";
  const targetItems = Math.max(1, itemCount ?? req.idealPizzaCount);
  const estimatedTotal = vendor.estimatedCostAud ?? targetItems * 18 + 10;
  const deliveryFee =
    vendor.deliveryFeeAud ??
    (estimatedTotal > 30 ? Math.min(20, Math.round(estimatedTotal * 0.05)) : 0);
  const foodTotal = Math.max(targetItems, estimatedTotal - deliveryFee);
  const unitPrice = Math.max(
    1,
    Math.round((foodTotal / targetItems) * 100) / 100,
  );

  const lines: OrderBreakdownLine[] = [];
  const active = constraints.dietary.filter((d) => d.active && d.count > 0);
  let assigned = 0;

  for (const tag of active) {
    const needed = Math.min(
      targetItems - assigned,
      Math.max(
        1,
        Math.round(
          (tag.count / Math.max(1, constraints.guestCount)) * targetItems,
        ),
      ),
    );
    if (needed <= 0) break;
    assigned += needed;
    lines.push({
      label: `${tag.name} catering selection`,
      quantity: needed,
      unitPriceAud: unitPrice,
      totalAud: Math.round(needed * unitPrice * 100) / 100,
      dietaryType: tag.name.toLowerCase(),
    });
  }

  const remaining = Math.max(0, targetItems - assigned);
  if (remaining > 0) {
    lines.push({
      label: "Standard catering selection",
      quantity: remaining,
      unitPriceAud: unitPrice,
      totalAud: Math.round(remaining * unitPrice * 100) / 100,
      dietaryType: "standard",
    });
  }

  const currentFood = lines.reduce((sum, l) => sum + l.totalAud, 0);
  const diff = Math.round((foodTotal - currentFood) * 100) / 100;
  if (lines.length > 0 && Math.abs(diff) > 0.01) {
    lines[lines.length - 1].totalAud =
      Math.round((lines[lines.length - 1].totalAud + diff) * 100) / 100;
  }

  if (deliveryFee > 0) {
    lines.push({
      label: "Estimated delivery",
      quantity: 1,
      unitPriceAud: deliveryFee,
      totalAud: deliveryFee,
      muted: true,
    });
  }

  const totalCost =
    Math.round(lines.reduce((sum, l) => sum + l.totalAud, 0) * 100) / 100;

  return {
    lines,
    totalItems: targetItems,
    totalPizzas: targetItems,
    totalSlices: 0,
    unitLabel,
    totalCost,
  };
}

function formatReadableDate(isoDate: string): string {
  if (!isoDate) return "the scheduled event date";
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function subtractMinutesFromTime(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm || "service time";
  const total = (((h * 60 + m - mins) % 1440) + 1440) % 1440;
  const date = new Date();
  date.setHours(Math.floor(total / 60), total % 60, 0, 0);
  return date.toLocaleTimeString("en-AU", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatReadableTime(hhmm: string): string {
  if (!hhmm) return "TBD";
  return subtractMinutesFromTime(hhmm, 0);
}

export function buildOrderScript(
  vendor: AiPizzeriaOption,
  constraints: EventConstraints,
  lines: OrderBreakdownLine[],
): string {
  const venue = constraints.location.trim() || "our event venue";
  const dateLabel = formatReadableDate(constraints.eventDate);
  const serviceLabel = formatReadableTime(constraints.eventTime);
  const arrivalLabel = constraints.eventTime
    ? subtractMinutesFromTime(constraints.eventTime, 20)
    : "20 mins before service";

  const orderLinesText = lines
    .filter((l) => !l.muted)
    .map((l) => `- ${l.quantity}x ${l.label}`)
    .join("\n");

  const foodNotesLine = constraints.foodNotes?.trim()
    ? `\n\nFood preference: ${constraints.foodNotes.trim()}`
    : "";

  const itemNoun =
    vendor.unitLabel === "pizzas" ? "standard pizzas" : "standard items";
  const activeDietary = constraints.dietary.filter(
    (d) => d.active && d.count > 0,
  );
  const dietaryNote =
    activeDietary.length > 0
      ? `\n\nPlease seal and label the dietary boxes (${activeDietary
          .map((d) => `${d.count} ${d.name}`)
          .join(", ")}) separately from the ${itemNoun} to avoid cross-contact.`
      : "";

  return `Hi ${vendor.name} team,\n\nWe would like to place a catering order for ${constraints.guestCount} guests at ${venue} on ${dateLabel}, arriving by ${arrivalLabel} (for ${serviceLabel} service).\n\nOrder:\n${orderLinesText}${foodNotesLine}${dietaryNote}\n\nThanks!`;
}

export function buildTeamExportText(
  vendor: AiPizzeriaOption,
  constraints: EventConstraints,
  lines: OrderBreakdownLine[],
  totalCost: number,
  script: string,
): string {
  const breakdown = lines
    .map(
      (l) =>
        `- ${l.muted ? l.label : `${l.quantity}x ${l.label}`}: $${l.totalAud.toFixed(2)}`,
    )
    .join("\n");

  const foodSelection = formatFoodSelection(
    constraints.foodTypes,
    constraints.foodNotes,
  );

  return [
    `CaterWise order summary`,
    `Vendor: ${vendor.name}`,
    vendor.cuisine ? `Cuisine: ${vendor.cuisine}` : null,
    `Address: ${vendor.address || "See map link"}`,
    vendor.phone ? `Phone: ${vendor.phone}` : null,
    vendor.link ? `Link: ${vendor.link}` : null,
    `Venue: ${constraints.location || "TBD"}`,
    foodSelection ? `Food: ${foodSelection}` : null,
    `Event: ${constraints.guestCount} guests · ${formatReadableDate(constraints.eventDate)} at ${formatReadableTime(constraints.eventTime)}`,
    `Budget: ${constraints.budget > 0 ? `$${constraints.budget.toLocaleString()}` : "TBD"}`,
    ``,
    `Order items:`,
    breakdown,
    `Estimated total: $${totalCost.toFixed(2)}`,
    ``,
    `Message:`,
    script,
  ]
    .filter((line) => line !== null)
    .join("\n");
}
