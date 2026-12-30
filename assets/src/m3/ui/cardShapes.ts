import { ShapeName } from "../shapes.ts";

const PAIRS: [ShapeName, ShapeName][] = [
  ["cookie9", "flower"],
  ["clover4", "cookie4"],
  ["arch", "softSquare"],
  ["sunny", "softBurst"],
  ["pill", "oval"],
  ["cookie6", "clover8"],
  ["slanted", "puffy"],
  ["gem", "cookie7"],
];

// A stable pair of shapes for a file, picked from its name: rest shape and hover shape.
export const cardShapes = (name: string): [ShapeName, ShapeName] => {
  let h = 7;
  for (let i = 0; i < name.length; i++) h = (h * 33 + name.charCodeAt(i)) | 0;
  return PAIRS[Math.abs(h) % PAIRS.length];
};
