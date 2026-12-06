import type {
  AiAgentPayload,
  AiAgentReply,
  AiPizzeriaOption,
  EventConstraints,
  OrderBreakdownLine,
} from "@/context/PlanningContext";

import {
  DEFAULT_VENUE,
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
  return `Allergy & cross-contact check required (${summary}): confirm separate prep surfaces, dedicated cutters, and sealed outer boxes with the vendor before payment.`;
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

type EvaluatedShop = {
  shop: VendorShop;
  option: AiPizzeriaOption;
  score: number;
  hasAllDiets: boolean;
  underBudget: boolean;
};

function evaluateShop(
  shop: VendorShop,
  req: PizzaRequirements,
  constraints: EventConstraints,
  coords: { latitude: number; longitude: number },
): EvaluatedShop {
  const shopMenu = MENU.filter((m) => m.shopId === shop.shopId);
  const distanceKm = calculateDistanceKm(
    coords.latitude,
    coords.longitude,
    shop.latitude,
    shop.longitude,
  );
  const etaMinutes = estimateEtaMinutes(distanceKm);

  const veganItem = cheapestItem(shopMenu, "vegan");
  const vegItem = cheapestItem(shopMenu, "vegetarian");
  const nonVegItem = cheapestItem(shopMenu, "non_vegetarian") ?? vegItem;

  const warnings: string[] = [];
  let hasAllDiets = true;
  const orderLines: OrderBreakdownLine[] = [];

  const pizzasForGuests = (count: number) =>
    Math.ceil((count * req.slicesPerPerson) / 8);

  if (req.veganGuests > 0) {
    const qty = pizzasForGuests(req.veganGuests);
    const chosen = veganItem ?? vegItem ?? shopMenu[0];
    if (!veganItem) {
      hasAllDiets = false;
      warnings.push(
        "No dedicated vegan pizza on menu — vegetarian Margherita substituted; confirm vegan cheese.",
      );
    }
    if (chosen) {
      orderLines.push({
        label: veganItem
          ? `${chosen.pizzaName} (Vegan)`
          : `${chosen.pizzaName} (Vegan req — confirm cheese)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: qty * chosen.slices,
        dietaryType: "vegan",
      });
    }
  }

  if (req.vegetarianGuests > 0) {
    const qty = pizzasForGuests(req.vegetarianGuests);
    const chosen = vegItem ?? veganItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.pizzaName} (Vegetarian)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: qty * chosen.slices,
        dietaryType: "vegetarian",
      });
    }
  }

  if (req.glutenFreeGuests > 0) {
    const qty = pizzasForGuests(req.glutenFreeGuests);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    const gfSurcharge = 3;
    if (chosen) {
      const unitPrice = chosen.price + gfSurcharge;
      orderLines.push({
        label: `${chosen.pizzaName} (Gluten-Free base)`,
        quantity: qty,
        unitPriceAud: unitPrice,
        totalAud: qty * unitPrice,
        slices: qty * chosen.slices,
        dietaryType: "gluten-free",
      });
    }
  }

  if (req.halalGuests > 0) {
    const qty = pizzasForGuests(req.halalGuests);
    const chosen = nonVegItem ?? vegItem ?? shopMenu[0];
    if (!shop.supportsHalal) {
      hasAllDiets = false;
      warnings.push(
        "Halal meat certification unconfirmed — use vegetarian options or verify halal prep.",
      );
    }
    if (chosen) {
      orderLines.push({
        label: shop.supportsHalal
          ? `${chosen.pizzaName} (Halal)`
          : `${vegItem?.pizzaName ?? chosen.pizzaName} (Halal — veg safe)`,
        quantity: qty,
        unitPriceAud: shop.supportsHalal
          ? chosen.price
          : (vegItem?.price ?? chosen.price),
        totalAud:
          qty *
          (shop.supportsHalal
            ? chosen.price
            : (vegItem?.price ?? chosen.price)),
        slices: qty * chosen.slices,
        dietaryType: "halal",
      });
    }
  }

  if (req.nutFreeGuests > 0) {
    const qty = pizzasForGuests(req.nutFreeGuests);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.pizzaName} (Nut-Free sealed)`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: qty * chosen.slices,
        dietaryType: "nut-free",
      });
    }
  }

  for (const custom of req.customDietary) {
    const qty = pizzasForGuests(custom.count);
    const chosen = vegItem ?? nonVegItem ?? shopMenu[0];
    if (chosen) {
      orderLines.push({
        label: `${chosen.pizzaName} (${custom.name})`,
        quantity: qty,
        unitPriceAud: chosen.price,
        totalAud: qty * chosen.price,
        slices: qty * chosen.slices,
        dietaryType: custom.name.toLowerCase(),
      });
    }
  }

  const allocatedPizzas = orderLines.reduce((sum, l) => sum + l.quantity, 0);
  const remainingPizzas = Math.max(0, req.idealPizzaCount - allocatedPizzas);
  if (remainingPizzas > 0) {
    const stdChoice = nonVegItem ?? vegItem ?? shopMenu[0];
    if (stdChoice) {
      orderLines.push({
        label: `${stdChoice.pizzaName} (Standard)`,
        quantity: remainingPizzas,
        unitPriceAud: stdChoice.price,
        totalAud: remainingPizzas * stdChoice.price,
        slices: remainingPizzas * stdChoice.slices,
        dietaryType: "standard",
      });
    }
  }

  orderLines.push({
    label: "Delivery & dietary carton labeling",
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
    whyParts.push("Covers active dietary needs in one order");
  } else {
    whyParts.push(`Rated ${shop.rating.toFixed(1)}/5 near Perth CBD`);
  }
  whyParts.push(`${distanceKm.toFixed(1)} km away (~${etaMinutes} min ETA)`);
  whyParts.push(`$${shop.deliveryFee} flat delivery`);

  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${shop.shopName} ${shop.address}`,
  )}`;

  const option: AiPizzeriaOption = {
    id: `engine-${shop.shopId.toLowerCase()}`,
    name: shop.shopName,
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

  return { shop, option, score, hasAllDiets, underBudget };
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
      appliedLabels.push("Prioritized lowest-cost vendor");
    } else if (
      /\b(?:fast|faster|quick|quicker|nearest|closest|eta|sooner)\b/.test(lower)
    ) {
      priority = "eta";
      appliedLabels.push("Prioritized fastest delivery");
    } else if (/\b(?:rating|quality|best rated|top rated)\b/.test(lower)) {
      priority = "rating";
      appliedLabels.push("Prioritized highest-rated vendor");
    }

    if (
      /\b(?:more food|extra|buffer|bigger|hungrier|more pizza)\b/.test(lower)
    ) {
      bufferMultiplier = Math.min(2.0, bufferMultiplier + 0.2);
      appliedLabels.push("Added +20% portion buffer");
    } else if (/\b(?:less food|fewer|smaller|lighter|reduce)\b/.test(lower)) {
      bufferMultiplier = Math.max(0.65, bufferMultiplier - 0.15);
      appliedLabels.push("Reduced portion volume (-15%)");
    }

    const dietBoostRegex =
      /(?:add|more|\+|extra)\s*(?:(\d+)\s*)?(vegan|vegetarian|gluten[- ]?free|gf|halal|nut[- ]?free)/gi;
    for (const m of lower.matchAll(dietBoostRegex)) {
      const amt = Math.max(1, Number(m[1] ?? 3));
      const kind = m[2];
      if (kind.includes("vegan")) {
        extraDietGuests.vegan += amt;
        appliedLabels.push(`+${amt} vegan guest allocation`);
      } else if (kind.includes("vegetarian")) {
        extraDietGuests.vegetarian += amt;
        appliedLabels.push(`+${amt} vegetarian guest allocation`);
      } else if (kind.includes("gluten") || kind === "gf") {
        extraDietGuests.glutenFree += amt;
        appliedLabels.push(`+${amt} GF guest allocation`);
      } else if (kind.includes("halal")) {
        extraDietGuests.halal += amt;
        appliedLabels.push(`+${amt} Halal guest allocation`);
      } else if (kind.includes("nut")) {
        extraDietGuests.nutFree += amt;
        appliedLabels.push(`+${amt} Nut-Free guest allocation`);
      }
    }

    if (/\b(?:avoid|exclude|skip|remove|not|don'?t use)\b/.test(lower)) {
      for (const shop of SHOPS) {
        const shortName = shop.shopName.toLowerCase();
        const letter = shop.shopId.replace("S0", "shop ").toLowerCase();
        if (
          lower.includes(letter) ||
          shortName
            .split(/[\s—-]+/)
            .some((word) => word.length > 3 && lower.includes(word))
        ) {
          excludedShopIds.add(shop.shopId);
          appliedLabels.push(`Excluded ${shop.shopName}`);
        }
      }
    }

    if (
      /\b(?:swap|different vendor|other vendor|alternative|next option)\b/.test(
        lower,
      )
    ) {
      const prevTop = previousReply?.pizzerias?.[0];
      if (prevTop?.id.startsWith("engine-s")) {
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
  const adjustedIdeal =
    directives.bufferMultiplier === 1
      ? baseReq.idealPizzaCount
      : Math.max(
          1,
          directives.bufferMultiplier > 1
            ? Math.max(
                baseReq.idealPizzaCount + 1,
                Math.round(
                  baseReq.idealPizzaCount * directives.bufferMultiplier,
                ),
              )
            : Math.round(baseReq.idealPizzaCount * directives.bufferMultiplier),
        );

  const req: PizzaRequirements = {
    ...baseReq,
    idealPizzaCount: adjustedIdeal,
    veganGuests: baseReq.veganGuests + directives.extraDietGuests.vegan,
    vegetarianGuests:
      baseReq.vegetarianGuests + directives.extraDietGuests.vegetarian,
    glutenFreeGuests:
      baseReq.glutenFreeGuests + directives.extraDietGuests.glutenFree,
    halalGuests: baseReq.halalGuests + directives.extraDietGuests.halal,
    nutFreeGuests: baseReq.nutFreeGuests + directives.extraDietGuests.nutFree,
  };

  const eligibleShops = SHOPS.filter(
    (s) => !directives.excludedShopIds.has(s.shopId),
  );
  const shopsPool = eligibleShops.length >= 2 ? eligibleShops : SHOPS;

  const evaluated = shopsPool.map((shop) =>
    evaluateShop(shop, req, payload, coords),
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

  const cheapest = byCost[0];
  const cheapestCost = cheapest?.option.estimatedCostAud ?? 0;
  const budget = Math.max(0, payload.budget);
  const underBudgetCount = evaluated.filter((e) => e.underBudget).length;
  const budgetRealistic = budget >= cheapestCost && cheapestCost > 0;

  let affordablePizzas = req.idealPizzaCount;
  if (!budgetRealistic && cheapest) {
    const foodBudget = Math.max(0, budget - cheapest.shop.deliveryFee);
    const shopMenu = MENU.filter((m) => m.shopId === cheapest.shop.shopId);
    const avgPrice =
      shopMenu.length > 0
        ? shopMenu.reduce((sum, m) => sum + m.price, 0) / shopMenu.length
        : 15;
    affordablePizzas = Math.max(0, Math.floor(foodBudget / avgPrice));
  }

  const pizzaCount = budgetRealistic ? req.idealPizzaCount : affordablePizzas;
  const smallGroupNote =
    payload.guestCount > 0 && payload.guestCount < 10
      ? " (small group order)"
      : "";
  const budgetNote = budgetRealistic
    ? `Budget of $${budget.toLocaleString()} covers ${req.idealPizzaCount} recommended pizzas${smallGroupNote} (${underBudgetCount} of ${evaluated.length} Perth vendors under ceiling).`
    : `Not a realistic budget for ${payload.guestCount} guests (${req.idealPizzaCount} ideal pizzas start at $${cheapestCost}). For $${budget.toLocaleString()} you can buy about ${affordablePizzas} pizzas before delivery.`;

  const optionA = byScore[0];
  const optionB =
    directives.priority === "cost"
      ? (byScore[1] ?? byScore[0])
      : (byCost.find((e) => e.shop.shopId !== optionA.shop.shopId) ??
        byScore[1]);

  const topIds = new Set(
    [optionA?.shop.shopId, optionB?.shop.shopId].filter(Boolean),
  );
  const otherVendors = byScore
    .filter((e) => !topIds.has(e.shop.shopId))
    .map((e) => e.option);

  const pizzerias = [optionA?.option, optionB?.option].filter(
    (p): p is AiPizzeriaOption => Boolean(p),
  );

  const formatPizzeriaText = (idx: number, p: AiPizzeriaOption) =>
    [
      `Pizzeria ${idx}:`,
      `- Name: ${p.name}`,
      `- Address: ${p.address}`,
      `- Why it fits: ${p.why}`,
      `- Estimated cost AUD: ${p.estimatedCostAud ?? 0}`,
      `- ETA minutes: ${p.etaMinutes ?? 0}`,
      `- Link: ${p.link}`,
    ].join("\n");

  const reply = [
    `Budget check: ${budgetRealistic ? "realistic" : "not realistic"}`,
    `Ideal pizzas for guests: ${req.idealPizzaCount}`,
    `Number of pizza: ${pizzaCount}`,
    `Budget note: ${budgetNote}`,
    "",
    pizzerias[0] ? formatPizzeriaText(1, pizzerias[0]) : "",
    "",
    pizzerias[1] ? formatPizzeriaText(2, pizzerias[1]) : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    reply,
    model: "Perth Dataset (Simulated)",
    provider: "CaterWise Engine",
    prompt: "Built-in deterministic planner",
    createdAt: new Date().toISOString(),
    pizzaCount,
    idealPizzaCount: req.idealPizzaCount,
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
  pizzaCount: number | null,
): {
  lines: OrderBreakdownLine[];
  totalPizzas: number;
  totalSlices: number;
  totalCost: number;
} {
  if (vendor.orderLines && vendor.orderLines.length > 0) {
    const pizzaLines = vendor.orderLines.filter((l) => !l.muted);
    const totalPizzas = pizzaLines.reduce((sum, l) => sum + l.quantity, 0);
    const totalSlices = pizzaLines.reduce(
      (sum, l) => sum + (l.slices ?? l.quantity * 8),
      0,
    );
    const totalCost = vendor.orderLines.reduce((sum, l) => sum + l.totalAud, 0);
    return {
      lines: vendor.orderLines,
      totalPizzas,
      totalSlices,
      totalCost,
    };
  }

  const req = calculatePizzaRequirements(constraints);
  const targetPizzas = Math.max(1, pizzaCount ?? req.idealPizzaCount);
  const estimatedTotal = vendor.estimatedCostAud ?? targetPizzas * 18 + 10;
  const deliveryFee =
    vendor.deliveryFeeAud ??
    (estimatedTotal > 30 ? Math.min(20, Math.round(estimatedTotal * 0.05)) : 0);
  const foodTotal = Math.max(targetPizzas, estimatedTotal - deliveryFee);
  const unitPrice = Math.max(
    1,
    Math.round((foodTotal / targetPizzas) * 100) / 100,
  );

  const lines: OrderBreakdownLine[] = [];
  const active = constraints.dietary.filter((d) => d.active && d.count > 0);
  let assigned = 0;

  for (const tag of active) {
    const needed = Math.min(
      targetPizzas - assigned,
      Math.max(1, Math.ceil((tag.count * req.slicesPerPerson) / 8)),
    );
    if (needed <= 0) break;
    assigned += needed;
    lines.push({
      label: `Large Pizzas (${tag.name})`,
      quantity: needed,
      unitPriceAud: unitPrice,
      totalAud: Math.round(needed * unitPrice * 100) / 100,
      slices: needed * 8,
      dietaryType: tag.name.toLowerCase(),
    });
  }

  const remaining = Math.max(0, targetPizzas - assigned);
  if (remaining > 0) {
    lines.push({
      label: "Large Pizzas (Classic Assorted)",
      quantity: remaining,
      unitPriceAud: unitPrice,
      totalAud: Math.round(remaining * unitPrice * 100) / 100,
      slices: remaining * 8,
      dietaryType: "standard",
    });
  }

  // Reconcile rounding difference on the largest pizza line so totals match
  const currentFood = lines.reduce((sum, l) => sum + l.totalAud, 0);
  const diff = Math.round((foodTotal - currentFood) * 100) / 100;
  if (lines.length > 0 && Math.abs(diff) > 0.01) {
    lines[lines.length - 1].totalAud =
      Math.round((lines[lines.length - 1].totalAud + diff) * 100) / 100;
  }

  if (deliveryFee > 0) {
    lines.push({
      label: "Estimated Delivery & Labeling",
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
    totalPizzas: targetPizzas,
    totalSlices: targetPizzas * 8,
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

  const orderSummary = lines
    .filter((l) => !l.muted)
    .map((l) => `${l.quantity}x ${l.label}`)
    .join(", ");

  const activeDietary = constraints.dietary.filter(
    (d) => d.active && d.count > 0,
  );
  const dietaryNote =
    activeDietary.length > 0
      ? `\n\nCRITICAL: Please seal and clearly label dietary boxes (${activeDietary
          .map((d) => `${d.count} ${d.name}`)
          .join(", ")}) separately from standard pizzas to avoid cross-contact.`
      : "";

  return `Hi ${vendor.name} team — we'd like to book a catering order for ${constraints.guestCount} guests at ${venue} on ${dateLabel}, arriving by ${arrivalLabel} (for ${serviceLabel} service).\n\nOrder: ${orderSummary}.${dietaryNote}`;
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

  return [
    `CaterWise Event Catering Plan`,
    `=============================`,
    `Vendor: ${vendor.name}`,
    `Address: ${vendor.address || "See map link"}`,
    vendor.phone ? `Phone: ${vendor.phone}` : null,
    vendor.link ? `Link: ${vendor.link}` : null,
    `Venue: ${constraints.location || "TBD"}`,
    `Event: ${constraints.guestCount} guests · ${formatReadableDate(constraints.eventDate)} at ${formatReadableTime(constraints.eventTime)}`,
    `Budget ceiling: ${constraints.budget > 0 ? `$${constraints.budget.toLocaleString()}` : "TBD"}`,
    ``,
    `Order Breakdown:`,
    breakdown,
    `Total Estimated Cost: $${totalCost.toFixed(2)}`,
    ``,
    `Order Script:`,
    script,
  ]
    .filter((line) => line !== null)
    .join("\n");
}
