import templates from "./templates.json";
export { templates };
export type Style = keyof typeof templates;
export type Slot = "top" | "bottom";
export type Size = "S" | "M" | "L" | "XL";
export const sizes: Size[] = ["S", "M", "L", "XL"];
export const ranges = {
  height: [150, 195, 170, "Chiều cao"],
  chest: [76, 116, 90, "Vòng ngực"],
  waist: [60, 106, 74, "Vòng eo"],
  hips: [78, 122, 94, "Vòng hông"],
  shoulders: [34, 53, 41, "Rộng vai"],
  inseam: [65, 95, 78, "Dài chân trong"],
  neckLength: [6, 13, 9, "Dài cổ"],
  footLength: [20, 32, 23, "Dài bàn chân"],
  weight: [40, 140, 62, "Cân nặng (hồ sơ)"],
} as const;
export type Measure = keyof typeof ranges;
export const haircuts = {
  none: "Ma-nơ-canh",
  short: "Tóc ngắn",
  bob: "Tóc dài",
  bun: "Tóc buộc thấp",
};
export type Body = Record<Measure, number> & {
  tone: string;
  hair: keyof typeof haircuts;
};
export function maxInseam(body: Body) {
  return Math.min(ranges.inseam[1], body.height - body.neckLength - 61);
}
export const tones = ["#e4bfa2", "#cba285", "#af8061", "#8e614a", "#654635"];
export const defaultBody: Body = {
  height: 170,
  chest: 90,
  waist: 74,
  hips: 94,
  shoulders: 41,
  inseam: 78,
  neckLength: 9,
  footLength: 23,
  weight: 62,
  hair: "short",
  tone: tones[0],
};
export type Avatar = { id: string; version: string; body: Body };
export type SizeChart = Partial<Record<Size, [number, number]>>;
export type Listing = {
  photoColors?: string[];
  colors: string[];
  chart: SizeChart;
  purchaseUrl?: string;
};
export type Product = {
  id: string;
  brand: string;
  name: string;
  style: Style;
  price: number;
  status: string;
  listing?: Listing;
};
export type Item = { productId: string; size: Size; color: string };
export type OutfitItems = Partial<Record<Slot, Item>>;
export type Look = {
  id: string;
  name: string;
  avatar: Avatar;
  items: OutfitItems;
};
export type Account = { id: string; email: string | null; role: string };
export type Shop = { id: string; name: string };
export type Studio = {
  photoEnabled: boolean;
  photoProvider: "huggingface" | "fashn" | null;
  account: Account;
  avatar: Avatar | null;
  products: Product[];
  looks: Look[];
  favorites: string[];
  shop: Shop | null;
  own: Product[];
  pending: Product[];
};
export function slotOf(style: Style) {
  return templates[style].slot as Slot;
}
export function defaultsFor(style: Style): Listing {
  return {
    colors: templates[style].palette,
    chart:
      slotOf(style) === "top"
        ? { S: [76, 88], M: [89, 96], L: [97, 104], XL: [105, 112] }
        : { S: [78, 92], M: [93, 100], L: [101, 108], XL: [109, 116] },
  };
}
export function optionsFor(p: Product) {
  return p.listing ?? defaultsFor(p.style);
}
export function suggest(body: Body, p: Product): Size | null {
  const measure = slotOf(p.style) === "top" ? body.chest : body.hips;
  const { chart } = optionsFor(p);
  return (
    sizes.find((size) => {
      const range = chart[size];
      return range && measure >= range[0] && measure <= range[1];
    }) ?? null
  );
}
export const seedProducts: Array<[string, Style, string, string, number]> = [
  ["air-tee", "tee", "Áo thun Air Cotton", "Mộc Atelier", 390000],
  ["forma-polo", "polo", "Polo Forma", "Studio Lặng", 540000],
  ["soft-knit", "sweater", "Áo len Soft Rib", "Mộc Atelier", 690000],
  ["line-tank", "tank", "Tank Line", "Nhà Nâu", 290000],
  ["arc-pants", "trousers", "Quần suông Arc", "Studio Lặng", 620000],
  ["raw-denim", "denim", "Jeans Raw Indigo", "Nhà Nâu", 720000],
  ["dune-shorts", "shorts", "Short Dune", "Mộc Atelier", 410000],
  ["fold-skirt", "skirt", "Chân váy Fold", "Nhà Nâu", 480000],
];
