import type { Mesh, Group } from "three";
import type { Body, Style, Size } from "../domain/model";
type Garment = { style: Style; size: Size; color: string };
export function loadModel(id: string): Promise<Mesh>;
export function wardrobe(
  body: Body,
  outfit: Garment[],
  assets: Record<string, Mesh>,
): Group;
export function clothing(body: Body, item: Garment, model?: Mesh): Group | Mesh;
