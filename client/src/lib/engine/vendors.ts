/**
 * Vendor reference data for the CaterWise planning engine.
 *
 * Mirrors `ai_engine/catering_data.xlsx` (sheets: shops, menu, guidelines)
 * from the AI engine prototype (`ai_engine/hackathon_backend.py`).
 * Marked as `simulated` reference data around Perth CBD — swap for live
 * supplier feeds before production ordering.
 */

export type VendorShop = {
  shopId: string;
  shopName: string;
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
  pizzaName: string;
  price: number;
  slices: number;
  dietaryType: MenuDietType;
};

export type PortionGuideline = {
  guidelineId: string;
  condition: string;
  slicesPerPerson: number;
};

export const VENDOR_DATA_STATUS = "simulated" as const;

export const SHOPS: VendorShop[] = [
  {
    shopId: "S01",
    shopName: "Pizza Shop A — St Georges CBD",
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
    shopName: "Pizza Shop B — Northbridge Kitchen",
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
    shopName: "Pizza Shop C — Mount Hawthorn Oven",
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
    shopName: "Pizza Shop D — South Perth Woodfire",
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
    shopName: "Pizza Shop E — Morley Stonebake",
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
];

export const MENU: MenuItem[] = [
  {
    menuId: "M01",
    shopId: "S01",
    pizzaName: "Margherita",
    price: 15,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M02",
    shopId: "S01",
    pizzaName: "Pepperoni",
    price: 18,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M03",
    shopId: "S01",
    pizzaName: "Spicy Chicken",
    price: 20,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M04",
    shopId: "S02",
    pizzaName: "Margherita",
    price: 12,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M05",
    shopId: "S02",
    pizzaName: "BBQ Chicken",
    price: 16,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M06",
    shopId: "S02",
    pizzaName: "Vegan Supreme",
    price: 17,
    slices: 8,
    dietaryType: "vegan",
  },
  {
    menuId: "M07",
    shopId: "S03",
    pizzaName: "Margherita",
    price: 10,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M08",
    shopId: "S03",
    pizzaName: "Spicy Chicken",
    price: 14,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M09",
    shopId: "S03",
    pizzaName: "Vegan Delight",
    price: 15,
    slices: 8,
    dietaryType: "vegan",
  },
  {
    menuId: "M10",
    shopId: "S04",
    pizzaName: "Veggie Supreme",
    price: 16,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M11",
    shopId: "S04",
    pizzaName: "Pepperoni",
    price: 17,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M12",
    shopId: "S05",
    pizzaName: "Margherita",
    price: 11,
    slices: 8,
    dietaryType: "vegetarian",
  },
  {
    menuId: "M13",
    shopId: "S05",
    pizzaName: "BBQ Chicken",
    price: 13,
    slices: 8,
    dietaryType: "non_vegetarian",
  },
  {
    menuId: "M14",
    shopId: "S05",
    pizzaName: "Vegan Supreme",
    price: 14,
    slices: 8,
    dietaryType: "vegan",
  },
];

export const GUIDELINES: PortionGuideline[] = [
  { guidelineId: "G01", condition: "Adult main meal", slicesPerPerson: 3 },
  { guidelineId: "G02", condition: "Adult snack", slicesPerPerson: 2 },
  { guidelineId: "G03", condition: "Child main meal", slicesPerPerson: 2 },
  { guidelineId: "G04", condition: "Other food available", slicesPerPerson: 2 },
];

/** Perth CBD — used when the venue address cannot be geocoded. */
export const DEFAULT_VENUE = { latitude: -31.9523, longitude: 115.8613 };
