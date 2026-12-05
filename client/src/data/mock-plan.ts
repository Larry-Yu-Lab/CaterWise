export type DietaryTag = {
  id: string;
  name: string;
  count: number;
  active: boolean;
};

export type VendorOption = {
  id: string;
  name: string;
  cuisine: string;
  badge: string;
  badgeTone: "primary" | "warning";
  cost: number;
  etaMinutes: number;
  matchRank: number;
  fulfillment: "Delivery" | "Pickup Only";
  note: string;
  isForkOption?: "A" | "B";
  subtitle?: string;
  underBudgetLabel?: string;
  highlights?: { icon: "check" | "warning"; text: string }[];
  logistics?: { icon: "truck" | "car" | "verified" | "split"; text: string }[];
};

export type OrderLine = {
  label: string;
  unit: string;
  total: string;
  muted?: boolean;
};

export const DEFAULT_DIETARY: DietaryTag[] = [
  { id: "gf", name: "Gluten-Free", count: 0, active: false },
  { id: "vegan", name: "Vegan", count: 0, active: false },
  { id: "halal", name: "Halal", count: 0, active: false },
  { id: "nut", name: "Nut-Free", count: 0, active: false },
];

export const AGE_OPTIONS = [
  { label: "Teens / University Students", value: 1.15 },
  { label: "Working Professionals", value: 1.0 },
  { label: "Mixed Family / Community", value: 0.9 },
  { label: "Corporate Executive", value: 1.05 },
];

export const DURATION_OPTIONS = [
  { label: "10-hour Hackathon", value: 1.1 },
  { label: "Half-day Workshop (4 hrs)", value: 1.0 },
  { label: "Lunch Briefing (90 mins)", value: 0.95 },
  { label: "Full Weekend Summit", value: 1.2 },
];

export const FORK_OPTIONS: VendorOption[] = [
  {
    id: "swan-river",
    name: "Swan River Kitchen & Co.",
    cuisine: "Modern Australian",
    badge: "AI Top Pick — Best Dietary Fit",
    badgeTone: "primary",
    cost: 1140,
    etaMinutes: 12,
    matchRank: 0,
    fulfillment: "Delivery",
    note: "",
    isForkOption: "A",
    subtitle: "Modern Australian • Sealed Individual Boxes",
    underBudgetLabel: "$60 under budget",
    logistics: [
      { icon: "truck", text: "12 mins away" },
      { icon: "verified", text: "100% GF & Halal verified" },
    ],
    highlights: [
      {
        icon: "check",
        text: "Covers all gluten-free & halal boxes in one order",
      },
      { icon: "check", text: "Arrives 20 mins before lunch rush." },
    ],
  },
  {
    id: "fremantle",
    name: "Fremantle Harvest Catering",
    cuisine: "Mediterranean & Wraps",
    badge: "Budget Saver — Extra Logistics",
    badgeTone: "warning",
    cost: 890,
    etaMinutes: 28,
    matchRank: 1,
    fulfillment: "Pickup Only",
    note: "",
    isForkOption: "B",
    subtitle: "Mediterranean & Wraps • Self-Pickup",
    underBudgetLabel: "$310 under budget",
    logistics: [
      { icon: "car", text: "28 mins away • Pickup Only" },
      { icon: "split", text: "Split GF order required" },
    ],
    highlights: [
      { icon: "check", text: "Saves $250 for snacks/drinks" },
      {
        icon: "warning",
        text: "Requires separate pickup for gluten-free meals.",
      },
    ],
  },
];

export const VENDOR_LIST: VendorOption[] = [
  {
    id: "northbridge",
    name: "Northbridge Noodle & Rice",
    cuisine: "Modern Asian",
    badge: "Halal & Vegan Match",
    badgeTone: "primary",
    cost: 1020,
    etaMinutes: 15,
    matchRank: 2,
    fulfillment: "Delivery",
    note: "Great price, but strict 24-hour advance order cutoff",
  },
  {
    id: "subiaco",
    name: "Subiaco Bowl Collective",
    cuisine: "Wholefood Bowls",
    badge: "100% GF & Nut-Free",
    badgeTone: "primary",
    cost: 1185,
    etaMinutes: 18,
    matchRank: 1,
    fulfillment: "Delivery",
    note: "Individual sealed bowls, though only $15 buffer under ceiling",
  },
  {
    id: "east-perth",
    name: "East Perth Smoke & Grill",
    cuisine: "Woodfire Grill",
    badge: "Halal Certified • Limited Vegan",
    badgeTone: "warning",
    cost: 1080,
    etaMinutes: 10,
    matchRank: 3,
    fulfillment: "Delivery",
    note: "Fastest arrival near Bloom WA, but limited vegan protein options",
  },
  {
    id: "mount-lawley",
    name: "Mount Lawley Mezze Co.",
    cuisine: "Mediterranean",
    badge: "GF & Vegan Friendly",
    badgeTone: "primary",
    cost: 1150,
    etaMinutes: 22,
    matchRank: 4,
    fulfillment: "Delivery",
    note: "Generous portions, requires 2-person unloading at venue dock",
  },
];

export const AUDIT_BREAKDOWN = [
  { label: "Standard Boxes", count: "68" },
  { label: "Dedicated GF", count: "6" },
  { label: "Halal", count: "8" },
  { label: "Vegan & Nut-Free", count: "6 (+7 buffer)" },
];

export const ORDER_LINES: OrderLine[] = [
  { label: "60x Chicken & Rice Bowls", unit: "$11.00", total: "$660.00" },
  { label: "8x Halal Lamb Wraps", unit: "$13.50", total: "$108.00" },
  { label: "6x Certified GF Quinoa Bowls", unit: "$14.50", total: "$87.00" },
  { label: "4x Vegan Salad Boxes", unit: "$13.00", total: "$52.00" },
  { label: "17x Buffer & Nut-Free Packs", unit: "$11.00", total: "$187.00" },
  {
    label: "Insulated Delivery & Labeling",
    unit: "—",
    total: "$46.00",
    muted: true,
  },
];

export const ORDER_SCRIPT = `Hi Swan River Kitchen team — we'd like to confirm a catering delivery for 75 guests at Bloom WA, Perth on Nov 14 arriving by 12:10 PM (for 12:30 PM service).

Order: 60x Chicken & Rice Bowls, 8x Halal Lamb Wraps, 6x Certified GF Quinoa Bowls, 4x Vegan Salad Boxes, 17x Nut-Free Buffer Packs.

CRITICAL: Please seal and clearly label the 6 Certified Gluten-Free (celiac-safe, separate prep) and 8 Halal boxes in distinct outer cartons to prevent cross-contamination.`;

export function formatCurrency(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}
