/**
 * The algorithm library, grouped by the method level that teaches it.
 * Every last-layer algorithm keeps the first two layers intact (checked in tests).
 */

export type AlgGroup = "beginner" | "oll-edges" | "oll-corners" | "pll-corners" | "pll-edges";

export interface Algorithm {
  id: string;
  name: string;
  moves: string;
  group: AlgGroup;
  /** how to spot the case on the top layer */
  recognize: string;
  /** a short memory / finger-trick hint */
  tip?: string;
}

export const GROUPS: { id: AlgGroup; title: string; level: "Beginner" | "Intermediate"; about: string }[] = [
  { id: "beginner", title: "Beginner method", level: "Beginner", about: "The six algorithms of the layer-by-layer method." },
  {
    id: "oll-edges",
    title: "OLL, step 1: yellow cross",
    level: "Intermediate",
    about: "Orient the top edges. A dot is solved by doing both algorithms.",
  },
  {
    id: "oll-corners",
    title: "OLL, step 2: yellow face",
    level: "Intermediate",
    about: "With the cross done, one algorithm makes the whole top yellow.",
  },
  {
    id: "pll-corners",
    title: "PLL, step 1: corners",
    level: "Intermediate",
    about: "Swap corners until every side has matching 'headlights'.",
  },
  {
    id: "pll-edges",
    title: "PLL, step 2: edges",
    level: "Intermediate",
    about: "Cycle or swap the edges to finish the cube.",
  },
];

export const ALGORITHMS: Algorithm[] = [
  // Beginner
  { id: "trigger", name: "Right trigger", moves: "R U R' U'", group: "beginner", recognize: "Inserts a bottom corner from the top-front-right spot. Repeat until it's solved.", tip: "Also called the “sexy move” — you'll use it everywhere." },
  { id: "middle-right", name: "Middle edge → right", moves: "U R U' R' U' F' U F", group: "beginner", recognize: "Top edge's front colour matches the front centre, top colour matches the right centre." },
  { id: "middle-left", name: "Middle edge → left", moves: "U' L' U L U F U' F'", group: "beginner", recognize: "Top edge's front colour matches the front centre, top colour matches the left centre." },
  { id: "yellow-cross", name: "Yellow cross", moves: "F R U R' U' F'", group: "beginner", recognize: "Dot, L-shape (held at back-left) or line (held left-to-right) on top." },
  { id: "yellow-edges", name: "Edge swap (Sune + U)", moves: "R U R' U R U2 R' U", group: "beginner", recognize: "Swaps the front and left top edges." },
  { id: "corner-cycle", name: "Corner cycle", moves: "U R U' L' U R' U' L", group: "beginner", recognize: "Cycles three top corners, keeping the front-right one in place." },
  { id: "corner-twist", name: "Corner twist", moves: "R' D' R D", group: "beginner", recognize: "Twists the front-right top corner. Repeat until yellow is on top." },

  // 2-look OLL: edges
  { id: "oll-line", name: "Line", moves: "F R U R' U' F'", group: "oll-edges", recognize: "Two opposite yellow edges on top. Hold the line horizontally (left-to-right).", tip: "The trigger R U R' U' wrapped in F … F'." },
  { id: "oll-l", name: "L-shape", moves: "f R U R' U' f'", group: "oll-edges", recognize: "Two neighbouring yellow edges on top. Hold the L at the back-left.", tip: "Same as Line, but with a wide f (front two layers)." },

  // 2-look OLL: corners (cross already done)
  { id: "sune", name: "Sune", moves: "R U R' U R U2 R'", group: "oll-corners", recognize: "One corner up — hold it at the front-left. The front-right corner shows yellow on its front.", tip: "Right hand only: R U R' U, then R U2 R'." },
  { id: "antisune", name: "Anti-Sune", moves: "R U2 R' U' R U' R'", group: "oll-corners", recognize: "One corner up — hold it at the back-right. The front-left corner shows yellow on its front.", tip: "Sune backwards." },
  { id: "oll-h", name: "H (double headlights)", moves: "F R U R' U' R U R' U' R U R' U' F'", group: "oll-corners", recognize: "No corners up. The yellow side stickers come in pairs: two on the front, two on the back.", tip: "F, three triggers, F'." },
  { id: "oll-pi", name: "Pi", moves: "R U2 R2 U' R2 U' R2 U2 R", group: "oll-corners", recognize: "No corners up. Both left corners show yellow on the left side; the right corners show yellow on the front and back." },
  { id: "oll-u", name: "Headlights (U)", moves: "R2 D R' U2 R D' R' U2 R'", group: "oll-corners", recognize: "Two corners up, both at the back. The front corners show yellow on the front, like headlights facing you.", tip: "Starts with R2 D — the D turn keeps the bottom safe." },
  { id: "oll-t", name: "T (chameleon)", moves: "r U R' U' r' F R F'", group: "oll-corners", recognize: "Two corners up, both on the right. The left corners show yellow on the front and back.", tip: "Wide r trigger, then F R F' (sledge-like)." },
  { id: "oll-l-corners", name: "L (bowtie)", moves: "F' r U R' U' r' F R", group: "oll-corners", recognize: "Two diagonal corners up: back-right and front-left. The others show yellow on the left (back-left corner) and right (front-right corner)." },

  // 2-look PLL: corners
  { id: "t-perm", name: "T-perm", moves: "R U R' U' R' F R2 U' R' U' R U R' F'", group: "pll-corners", recognize: "One side has headlights (two matching corner colours). Put the headlights on the left.", tip: "Swaps the two right corners (and two edges). Very common — worth mastering." },
  { id: "y-perm", name: "Y-perm", moves: "F R U' R' U' R U R' F' R U R' U' R' F R F'", group: "pll-corners", recognize: "No headlights anywhere: two corners need swapping diagonally. Any angle works.", tip: "Two halves: F R U' R' U' R U R' F', then R U R' U' R' F R F'." },

  // 2-look PLL: edges
  { id: "ua-perm", name: "Ua-perm", moves: "R U' R U R U R U' R' U' R2", group: "pll-edges", recognize: "One side fully solved. Put it at the back; the other three edges cycle counter-clockwise (seen from above).", tip: "R U' then R U ×3, then R U' R' U' R2." },
  { id: "ub-perm", name: "Ub-perm", moves: "R2 U R U R' U' R' U' R' U R'", group: "pll-edges", recognize: "One side fully solved. Put it at the back; the other three edges cycle clockwise (seen from above).", tip: "The inverse of Ua." },
  { id: "h-perm", name: "H-perm", moves: "M2 U M2 U2 M2 U M2", group: "pll-edges", recognize: "No side solved; opposite edges swap (each side's edge matches the opposite side).", tip: "M2 = middle slice twice. Just M2 and U turns." },
  { id: "z-perm", name: "Z-perm", moves: "M' U M2 U M2 U M' U2 M2 U'", group: "pll-edges", recognize: "No side solved; edges swap in two neighbouring pairs. Hold it so the swaps are front↔left and back↔right.", tip: "Like H-perm, with M' at the start and middle." },
];

export const algById = (id: string) => ALGORITHMS.find((a) => a.id === id)!;
export const algsInGroup = (g: AlgGroup) => ALGORITHMS.filter((a) => a.group === g);
