/**
 * Vendor reference data for the CaterWise planning engine.
 *
 * Includes multi-cuisine simulated reference caterers around Perth CBD plus the
 * original pizza dataset mirroring `ai_engine/catering_data.xlsx`.
 */

export type FoodOptionId =
  | "sandwiches"
  | "bowls"
  | "asian"
  | "bbq"
  | "pizza"
  | "mexican"
  | "grazing"
  | "any";

export type FoodOptionMeta = {
  id: FoodOptionId;
  label: string;
  unitSingular: string;
  unitPlural: string;
  servesPerUnit: number;
};

export const FOOD_OPTIONS: FoodOptionMeta[] = [
  {
    id: "sandwiches",
    label: "Sandwiches & wraps",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 5,
  },
  {
    id: "bowls",
    label: "Salads & bowls",
    unitSingular: "bowl",
    unitPlural: "bowls",
    servesPerUnit: 1,
  },
  {
    id: "asian",
    label: "Asian / noodles & rice",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
  },
  {
    id: "bbq",
    label: "BBQ & burgers",
    unitSingular: "pack",
    unitPlural: "packs",
    servesPerUnit: 1,
  },
  {
    id: "pizza",
    label: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
  },
  {
    id: "mexican",
    label: "Mexican / tacos",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
  },
  {
    id: "grazing",
    label: "Grazing & pastries",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 6,
  },
  {
    id: "any",
    label: "Open to suggestions",
    unitSingular: "item",
    unitPlural: "items",
    servesPerUnit: 1,
  },
];

export type VendorShop = {
  shopId: string;
  shopName: string;
  foodType: Exclude<FoodOptionId, "any">;
  cuisineLabel: string;
  unitSingular: string;
  unitPlural: string;
  servesPerUnit: number;
  address: string;
  phone: string;
  cutoffNote: string;
  latitude: number;
  longitude: number;
  deliveryFee: number;
  rating: number;
  supportsGlutenFree: boolean;
  supportsHalal: boolean;
  supportsNutFree: boolean;
};

export type MenuDietType = "vegan" | "vegetarian" | "non_vegetarian";

export type MenuItem = {
  menuId: string;
  shopId: string;
  itemName: string;
  price: number;
  slices?: number;
  dietaryType: MenuDietType;
};

export type PortionGuideline = {
  guidelineId: string;
  condition: string;
  slicesPerPerson: number;
};

export const VENDOR_DATA_STATUS = "simulated" as const;

export const SHOPS: VendorShop[] = [
  // Sandwiches & wraps
  {
    shopId: "W01",
    shopName: "Swan River Kitchen & Co.",
    foodType: "sandwiches",
    cuisineLabel: "Sandwiches & wraps",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 5,
    address: "120 St Georges Terrace, Perth WA 6000",
    phone: "(08) 6142 9101",
    cutoffNote: "Order by 2:00 PM the day before",
    latitude: -31.953,
    longitude: 115.858,
    deliveryFee: 15,
    rating: 4.7,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "W02",
    shopName: "Subiaco Deli & Bakehouse",
    foodType: "sandwiches",
    cuisineLabel: "Sandwiches & wraps",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 5,
    address: "185 Rokeby Road, Subiaco WA 6008",
    phone: "(08) 6142 9102",
    cutoffNote: "Order at least 4 hours ahead",
    latitude: -31.948,
    longitude: 115.823,
    deliveryFee: 12,
    rating: 4.5,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "W03",
    shopName: "Fremantle Harvest Catering",
    foodType: "sandwiches",
    cuisineLabel: "Sandwiches & wraps",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 5,
    address: "62 High Street, Fremantle WA 6160",
    phone: "(08) 6142 9103",
    cutoffNote: "24-hour advance notice",
    latitude: -32.054,
    longitude: 115.744,
    deliveryFee: 18,
    rating: 4.4,
    supportsGlutenFree: true,
    supportsHalal: false,
    supportsNutFree: true,
  },

  // Salads & bowls
  {
    shopId: "B01",
    shopName: "Subiaco Bowl Collective",
    foodType: "bowls",
    cuisineLabel: "Salads & bowls",
    unitSingular: "bowl",
    unitPlural: "bowls",
    servesPerUnit: 1,
    address: "412 Hay Street, Subiaco WA 6008",
    phone: "(08) 6142 9201",
    cutoffNote: "Order at least 3 hours ahead",
    latitude: -31.946,
    longitude: 115.825,
    deliveryFee: 14,
    rating: 4.6,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "B02",
    shopName: "West Perth Green Kitchen",
    foodType: "bowls",
    cuisineLabel: "Salads & bowls",
    unitSingular: "bowl",
    unitPlural: "bowls",
    servesPerUnit: 1,
    address: "88 Kings Park Road, West Perth WA 6005",
    phone: "(08) 6142 9202",
    cutoffNote: "Order by 9:30 AM on event day",
    latitude: -31.949,
    longitude: 115.84,
    deliveryFee: 10,
    rating: 4.5,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },

  // Asian / noodles & rice
  {
    shopId: "A01",
    shopName: "Northbridge Noodle & Rice",
    foodType: "asian",
    cuisineLabel: "Asian / noodles & rice",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
    address: "228 William Street, Northbridge WA 6003",
    phone: "(08) 6142 9301",
    cutoffNote: "24-hour notice for groups over 25",
    latitude: -31.944,
    longitude: 115.859,
    deliveryFee: 10,
    rating: 4.6,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "A02",
    shopName: "East Perth Bento & Roll",
    foodType: "asian",
    cuisineLabel: "Asian / noodles & rice",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
    address: "45 Royal Street, East Perth WA 6004",
    phone: "(08) 6142 9302",
    cutoffNote: "Order at least 3 hours ahead",
    latitude: -31.953,
    longitude: 115.876,
    deliveryFee: 12,
    rating: 4.7,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "A03",
    shopName: "Leederville Dumpling House",
    foodType: "asian",
    cuisineLabel: "Asian / noodles & rice",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
    address: "134 Oxford Street, Leederville WA 6007",
    phone: "(08) 6142 9303",
    cutoffNote: "Order at least 4 hours ahead",
    latitude: -31.936,
    longitude: 115.841,
    deliveryFee: 12,
    rating: 4.4,
    supportsGlutenFree: true,
    supportsHalal: false,
    supportsNutFree: true,
  },

  // BBQ & burgers
  {
    shopId: "Q01",
    shopName: "East Perth Smoke & Grill",
    foodType: "bbq",
    cuisineLabel: "BBQ & burgers",
    unitSingular: "pack",
    unitPlural: "packs",
    servesPerUnit: 1,
    address: "190 Adelaide Terrace, Perth WA 6000",
    phone: "(08) 6142 9401",
    cutoffNote: "Order at least 3 hours ahead",
    latitude: -31.958,
    longitude: 115.87,
    deliveryFee: 15,
    rating: 4.6,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "Q02",
    shopName: "Claisebrook Slider Co.",
    foodType: "bbq",
    cuisineLabel: "BBQ & burgers",
    unitSingular: "pack",
    unitPlural: "packs",
    servesPerUnit: 1,
    address: "18 Plain Street, East Perth WA 6004",
    phone: "(08) 6142 9402",
    cutoffNote: "Order by 10:00 AM on event day",
    latitude: -31.955,
    longitude: 115.873,
    deliveryFee: 12,
    rating: 4.5,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },

  // Pizza
  {
    shopId: "S01",
    shopName: "St Georges Pizza Co.",
    foodType: "pizza",
    cuisineLabel: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
    address: "148 St Georges Terrace, Perth WA 6000",
    phone: "(08) 6142 8801",
    cutoffNote: "Order at least 3 hours before delivery",
    latitude: -31.9505,
    longitude: 115.8605,
    deliveryFee: 5,
    rating: 4.5,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "S02",
    shopName: "Northbridge Woodfire",
    foodType: "pizza",
    cuisineLabel: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
    address: "212 William Street, Northbridge WA 6003",
    phone: "(08) 6142 8802",
    cutoffNote: "Order at least 4 hours before delivery",
    latitude: -31.94,
    longitude: 115.85,
    deliveryFee: 8,
    rating: 4.3,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "S03",
    shopName: "Mt Hawthorn Bakehouse",
    foodType: "pizza",
    cuisineLabel: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
    address: "174 Scarborough Beach Road, Mount Hawthorn WA 6016",
    phone: "(08) 6142 8803",
    cutoffNote: "Order before 10:00 AM on event day",
    latitude: -31.92,
    longitude: 115.84,
    deliveryFee: 12,
    rating: 4.6,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "S04",
    shopName: "South Perth Pizzeria",
    foodType: "pizza",
    cuisineLabel: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
    address: "35 Mends Street, South Perth WA 6151",
    phone: "(08) 6142 8804",
    cutoffNote: "Order at least 2 hours before delivery",
    latitude: -31.97,
    longitude: 115.88,
    deliveryFee: 7,
    rating: 4.2,
    supportsGlutenFree: true,
    supportsHalal: false,
    supportsNutFree: true,
  },
  {
    shopId: "S05",
    shopName: "Dianella Stone Oven",
    foodType: "pizza",
    cuisineLabel: "Pizza",
    unitSingular: "pizza",
    unitPlural: "pizzas",
    servesPerUnit: 2.67,
    address: "98 Walter Road West, Dianella WA 6059",
    phone: "(08) 6142 8805",
    cutoffNote: "24-hour advance notice for bulk orders",
    latitude: -31.9,
    longitude: 115.87,
    deliveryFee: 15,
    rating: 4.4,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },

  // Mexican / tacos
  {
    shopId: "X01",
    shopName: "Mount Lawley Cantina",
    foodType: "mexican",
    cuisineLabel: "Mexican / tacos",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
    address: "615 Beaufort Street, Mount Lawley WA 6050",
    phone: "(08) 6142 9501",
    cutoffNote: "Order at least 3 hours ahead",
    latitude: -31.933,
    longitude: 115.872,
    deliveryFee: 14,
    rating: 4.6,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "X02",
    shopName: "Perth CBD Taqueria",
    foodType: "mexican",
    cuisineLabel: "Mexican / tacos",
    unitSingular: "box",
    unitPlural: "boxes",
    servesPerUnit: 1,
    address: "260 Murray Street, Perth WA 6000",
    phone: "(08) 6142 9502",
    cutoffNote: "Order at least 2 hours ahead",
    latitude: -31.951,
    longitude: 115.859,
    deliveryFee: 9,
    rating: 4.4,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },

  // Grazing & pastries
  {
    shopId: "G01",
    shopName: "Mount Lawley Mezze Co.",
    foodType: "grazing",
    cuisineLabel: "Grazing & pastries",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 6,
    address: "580 Beaufort Street, Mount Lawley WA 6050",
    phone: "(08) 6142 9601",
    cutoffNote: "24-hour advance notice",
    latitude: -31.934,
    longitude: 115.871,
    deliveryFee: 15,
    rating: 4.7,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
  {
    shopId: "G02",
    shopName: "Perth Artisan Grazing",
    foodType: "grazing",
    cuisineLabel: "Grazing & pastries",
    unitSingular: "platter",
    unitPlural: "platters",
    servesPerUnit: 6,
    address: "94 Barrack Street, Perth WA 6000",
    phone: "(08) 6142 9602",
    cutoffNote: "Order by 3:00 PM the day before",
    latitude: -31.953,
    longitude: 115.86,
    deliveryFee: 12,
    rating: 4.5,
    supportsGlutenFree: true,
    supportsHalal: true,
    supportsNutFree: true,
  },
];

export const MENU: MenuItem[] = [
  // Sandwiches & wraps
  {
    menuId: "MW01",
    shopId: "W01",
    itemName: "Wrap Platter",
    price: 54,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MW02",
    shopId: "W01",
    itemName: "Vegetarian Sandwich Platter",
    price: 48,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MW03",
    shopId: "W01",
    itemName: "Vegan Mezze Wrap Platter",
    price: 52,
    dietaryType: "vegan",
  },
  {
    menuId: "MW04",
    shopId: "W02",
    itemName: "Assorted Focaccia Platter",
    price: 50,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MW05",
    shopId: "W02",
    itemName: "Roast Veg Baguette Platter",
    price: 45,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MW06",
    shopId: "W02",
    itemName: "Vegan Salad Wrap Platter",
    price: 49,
    dietaryType: "vegan",
  },
  {
    menuId: "MW07",
    shopId: "W03",
    itemName: "Classic Deli Platter",
    price: 42,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MW08",
    shopId: "W03",
    itemName: "Veggie Wrap Platter",
    price: 40,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MW09",
    shopId: "W03",
    itemName: "Plant-Based Platter",
    price: 44,
    dietaryType: "vegan",
  },

  // Salads & bowls
  {
    menuId: "MB01",
    shopId: "B01",
    itemName: "Chicken Grain Bowl",
    price: 16,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MB02",
    shopId: "B01",
    itemName: "Haloumi Harvest Bowl",
    price: 15,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MB03",
    shopId: "B01",
    itemName: "Vegan Quinoa Bowl",
    price: 15,
    dietaryType: "vegan",
  },
  {
    menuId: "MB04",
    shopId: "B02",
    itemName: "Teriyaki Salmon Bowl",
    price: 17,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MB05",
    shopId: "B02",
    itemName: "Roast Veg Salad Bowl",
    price: 14,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MB06",
    shopId: "B02",
    itemName: "Crispy Tofu Bowl",
    price: 14,
    dietaryType: "vegan",
  },

  // Asian / noodles & rice
  {
    menuId: "MA01",
    shopId: "A01",
    itemName: "Chicken Fried Rice Box",
    price: 15,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MA02",
    shopId: "A01",
    itemName: "Veg Hokkien Noodle Box",
    price: 13,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MA03",
    shopId: "A01",
    itemName: "Vegan Tofu Pad Thai",
    price: 14,
    dietaryType: "vegan",
  },
  {
    menuId: "MA04",
    shopId: "A02",
    itemName: "Teriyaki Chicken Bento",
    price: 17,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MA05",
    shopId: "A02",
    itemName: "Vegetarian Sushi & Rice Box",
    price: 15,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MA06",
    shopId: "A02",
    itemName: "Vegan Edamame Bento",
    price: 15,
    dietaryType: "vegan",
  },
  {
    menuId: "MA07",
    shopId: "A03",
    itemName: "Pork & Chive Dumpling Box",
    price: 14,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MA08",
    shopId: "A03",
    itemName: "Veg Dumpling & Rice Box",
    price: 13,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MA09",
    shopId: "A03",
    itemName: "Vegan Gyoza Box",
    price: 14,
    dietaryType: "vegan",
  },

  // BBQ & burgers
  {
    menuId: "MQ01",
    shopId: "Q01",
    itemName: "Smoked Chicken & Slaw Pack",
    price: 18,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MQ02",
    shopId: "Q01",
    itemName: "Grilled Haloumi Burger Pack",
    price: 16,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MQ03",
    shopId: "Q01",
    itemName: "Vegan Jackfruit Slider Pack",
    price: 16,
    dietaryType: "vegan",
  },
  {
    menuId: "MQ04",
    shopId: "Q02",
    itemName: "Beef & Chicken Slider Pack",
    price: 16,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MQ05",
    shopId: "Q02",
    itemName: "Veggie Patty Slider Pack",
    price: 14,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MQ06",
    shopId: "Q02",
    itemName: "Plant-Based Slider Pack",
    price: 15,
    dietaryType: "vegan",
  },

  // Pizza
  {
    menuId: "M01",
    shopId: "S01",
    itemName: "Margherita",
    price: 15,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M02",
    shopId: "S01",
    itemName: "Pepperoni",
    price: 18,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M03",
    shopId: "S01",
    itemName: "Spicy Chicken",
    price: 20,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M04",
    shopId: "S02",
    itemName: "Margherita",
    price: 12,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M05",
    shopId: "S02",
    itemName: "BBQ Chicken",
    price: 16,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M06",
    shopId: "S02",
    itemName: "Vegan Supreme",
    price: 17,
    slices: 8,
    dietaryType: "vegan",
  },
  {
    menuId: "M07",
    shopId: "S03",
    itemName: "Margherita",
    price: 10,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M08",
    shopId: "S03",
    itemName: "Spicy Chicken",
    price: 14,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M09",
    shopId: "S03",
    itemName: "Vegan Delight",
    price: 15,
    slices: 8,
    dietaryType: "vegan",
  },
  {
    menuId: "M10",
    shopId: "S04",
    itemName: "Veggie Supreme",
    price: 16,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M11",
    shopId: "S04",
    itemName: "Pepperoni",
    price: 17,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M12",
    shopId: "S05",
    itemName: "Margherita",
    price: 11,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M13",
    shopId: "S05",
    itemName: "BBQ Chicken",
    price: 13,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M14",
    shopId: "S05",
    itemName: "Vegan Supreme",
    price: 14,
    slices: 8,
    dietaryType: "vegan",
  },

  // Mexican / tacos
  {
    menuId: "MX01",
    shopId: "X01",
    itemName: "Chicken Burrito Bowl Box",
    price: 16,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MX02",
    shopId: "X01",
    itemName: "Roasted Corn Taco Box",
    price: 14,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MX03",
    shopId: "X01",
    itemName: "Black Bean Vegan Box",
    price: 14,
    dietaryType: "vegan",
  },
  {
    menuId: "MX04",
    shopId: "X02",
    itemName: "Soft Taco Trio Box",
    price: 15,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MX05",
    shopId: "X02",
    itemName: "Veg Quesadilla Box",
    price: 13,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MX06",
    shopId: "X02",
    itemName: "Vegan Fajita Box",
    price: 14,
    dietaryType: "vegan",
  },

  // Grazing & pastries
  {
    menuId: "MG01",
    shopId: "G01",
    itemName: "Savoury Grazing Platter",
    price: 68,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MG02",
    shopId: "G01",
    itemName: "Mediterranean Mezze Platter",
    price: 62,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MG03",
    shopId: "G01",
    itemName: "Vegan Dip & Crudites Platter",
    price: 58,
    dietaryType: "vegan",
  },
  {
    menuId: "MG04",
    shopId: "G02",
    itemName: "Morning Tea & Pastry Box",
    price: 56,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "MG05",
    shopId: "G02",
    itemName: "Cheese & Fruit Platter",
    price: 60,
    dietaryType: "vegetarian",
  },
  {
    menuId: "MG06",
    shopId: "G02",
    itemName: "Plant-Based Grazing Box",
    price: 58,
    dietaryType: "vegan",
  },
];

export const GUIDELINES: PortionGuideline[] = [
  { guidelineId: "G01", condition: "Adult main meal", slicesPerPerson: 3 },
  { guidelineId: "G02", condition: "Adult snack", slicesPerPerson: 2 },
  { guidelineId: "G03", condition: "Child main meal", slicesPerPerson: 2 },
  { guidelineId: "G04", condition: "Other food available", slicesPerPerson: 2 },
];

/** Perth CBD, used when the venue address cannot be geocoded. */
export const DEFAULT_VENUE = { latitude: -31.9523, longitude: 115.8613 };

export function formatFoodSelection(
  foodTypes?: string[],
  foodNotes?: string,
): string {
  const ids = Array.isArray(foodTypes) ? foodTypes : [];
  const labels = ids
    .map((id) => FOOD_OPTIONS.find((opt) => opt.id === id)?.label ?? id)
    .filter(Boolean);
  const note = (foodNotes ?? "").trim();
  if (note) {
    labels.push(note);
  }
  return labels.join(", ");
}
