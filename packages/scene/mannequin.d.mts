import type { Group } from "three";
import type { Body, Style, Size } from "../domain/model";
export function dimensions(
  body: Body,
): Record<
  | "hipY"
  | "waistY"
  | "chestY"
  | "neck"
  | "hip"
  | "waist"
  | "chest"
  | "shoulder",
  number
>;
export function mannequin(
  body: Body,
  options?: {
    portrait?: boolean;
    top?: Style;
    bottom?: Style;
    shoes?: boolean;
    detailedLimbs?: boolean;
  },
): Group;
export function garment(
  body: Body,
  style: Style,
  size: Size,
  color: string,
): Group;
export function dispose(group: Group): void;
