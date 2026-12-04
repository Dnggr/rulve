import { parseMove } from "./model";

const BASE: Record<string, [string, string]> = {
  // [clockwise text, counter-clockwise text]
  R: ["Right face up", "Right face down"],
  L: ["Left face down", "Left face up"],
  U: ["Top layer to the left", "Top layer to the right"],
  D: ["Bottom layer to the right", "Bottom layer to the left"],
  F: ["Front face clockwise", "Front face counter-clockwise"],
  B: ["Back face: top goes left", "Back face: top goes right"],
  M: ["Middle slice down (like L)", "Middle slice up (like R)"],
  E: ["Equator slice to the right (like D)", "Equator slice to the left (like D')"],
  S: ["Standing slice clockwise (like F)", "Standing slice counter-clockwise"],
  x: ["Tilt whole cube: front goes up", "Tilt whole cube: front goes down"],
  y: ["Turn whole cube: right side comes to the front", "Turn whole cube: left side comes to the front"],
  z: ["Roll whole cube clockwise", "Roll whole cube counter-clockwise"],
};

const TWICE: Record<string, string> = {
  R: "Right face twice",
  L: "Left face twice",
  U: "Top layer twice",
  D: "Bottom layer twice",
  F: "Front face twice",
  B: "Back face twice",
  M: "Middle slice twice",
  E: "Equator slice twice",
  S: "Standing slice twice",
  x: "Flip whole cube over (front goes to the back)",
  y: "Turn whole cube around (180°)",
  z: "Roll whole cube upside down",
};

export function describeMove(token: string): string {
  const { base } = parseMove(token);
  const wide = "rludfb".includes(base);
  const key = wide ? base.toUpperCase() : base;
  let text: string;
  if (token.endsWith("2")) text = TWICE[key];
  else text = BASE[key][token.endsWith("'") ? 1 : 0];
  return wide ? `${text} (two layers)` : text;
}

export const isRotation = (token: string) => /^[xyz]/.test(token);

export const NOTATION_GUIDE: { move: string; text: string }[] = [
  { move: "R", text: "Turn the Right face clockwise (as if you were looking at it): it goes up." },
  { move: "L", text: "Turn the Left face clockwise: it goes down." },
  { move: "U", text: "Turn the Up (top) layer clockwise: the front goes to the left." },
  { move: "D", text: "Turn the Down (bottom) layer clockwise: the front goes to the right." },
  { move: "F", text: "Turn the Front face clockwise, like a steering wheel to the right." },
  { move: "B", text: "Turn the Back face clockwise as seen from behind: the top goes left." },
  { move: "R'", text: "An apostrophe (say “prime”) means counter-clockwise: the right face goes down." },
  { move: "U2", text: "A 2 means turn it twice (180°). Direction doesn't matter." },
  { move: "y", text: "Lowercase x, y, z rotate the whole cube in your hands. y: the right side comes to the front." },
  { move: "M", text: "The Middle slice between L and R. It turns the same way as L (down)." },
  { move: "r", text: "Lowercase r, f, … are wide moves: turn that face together with the middle slice behind it." },
];
