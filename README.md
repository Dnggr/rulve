# rulve

**rubik's + solve** — enter your scrambled Rubik's cube, watch it solve on a 3D cube, and learn every step.

## Version 1

- **Cube input**: paint the 6 faces (tap or drag), with hold-instructions, neighbour-colour hints and a live 3D preview.
- **Validation**: sticker counts, impossible pieces, twisted corners, flipped edges and swapped pieces, with the problem stickers highlighted.
- **Beginner (layer-by-layer) solver** that produces teachable steps: white cross → white corners → middle layer → yellow cross → yellow edges → yellow corner positions → yellow corner twists.
- **Step-by-step player**: animated 3D moves, highlights the pieces each step is about, plain-English move descriptions, speed control, keyboard shortcuts (←/→ move, Shift+←/→ step, Space play).
- Works on phones; runs fully in the browser, with no backend.

## Version 2 — camera scanning

- Live 3×3 guide with per-sticker colour dots, a wrong-face warning, and auto-capture once you hold still.
- Whole-cube colour classification: balanced assignment against the six centres (exactly 9 of each colour), hue-weighted colour distance, automatic red/orange scheme detection, and a repair search that swaps the least certain stickers if the result is an impossible cube.
- Review screen, then the uncertain stickers are flagged with **?** in the editor until confirmed.

## Level 2 — Intermediate (4-look last layer)

- Method picker: Beginner or Intermediate. Both share the first two layers.
- 2-look OLL (2 + 7 algorithms) and 2-look PLL (2 + 4 algorithms): one algorithm per look, chosen by a cheapest-first search (fewest algorithms, then fewest moves). Tested on 1,500 scrambles; every case is covered.
- Top-down case diagrams and recognition hints in every last-layer step (beginner steps get diagrams too).
- `/algorithms`: the full library with case diagrams, a 3D player for each algorithm, and a recognition quiz (OLL corners, PLL) shown from random angles.

## Level 3 — Advanced (CFOP)

- **Cross:** the shortest possible cross (never more than 8 moves), from a distance table over all four cross edges.
- **F2L:** one corner+edge pair at a time, always worked at the front-right. Every one of the 149 pair positions has a precomputed shortest solution using U turns and quarter turns of R and F (`scripts/gen-f2l.ts` → `src/lib/cube/f2l-table.ts`). Pieces stuck in the wrong slot are popped out first with R U R'.
- **OLL / PLL:** all 57 + 21 algorithms. Tests prove every top pattern (216) and every top arrangement (288) is solved by exactly one of them.
- Average solve: about 61 moves (Intermediate: 128, Beginner: 155).
- `/algorithms` has level tabs, all 41 F2L cases with 3D-style diagrams, OLL by shape family, a simple CFOP explainer, and quizzes for OLL families and all 21 PLLs.
- Case descriptions are generated from the cube itself (`src/lib/cube/cases.ts`), so the text always matches the picture.

## Level 4 — Master

- **Shortest solutions:** Kociemba's two-phase algorithm (`src/lib/solver/twophase.ts`) runs in a web worker and finds ~20-move solutions in under a second (tested: 500 cubes, average 20.1 moves, never more than 22). The solver shows it in two parts: "tidy up", then "finish with only U/D and half turns", next to the CFOP move count for the same cube.
- **Timer** (`/timer`): hold-to-start competition timer with optional 15 s inspection (+2 / DNF), official-style random-state scrambles with a cube-net preview, best / ao5 / ao12 / mean (WCA trimming rules), a progress chart and a solve list with penalties.
- **Case trainer** (`/train`): drills OLL, PLL or F2L cases (filter by family). Setups are short face-turn scrambles from the two-phase solver, so they don't give the algorithm away. Cases you haven't tried come first, then the slowest ones come up more often.
- **Cross trainer** (`/train`): 15 s to plan the cross, then do it. Afterwards it shows the shortest cross in 3D, and the shortest cross on every colour (colour neutrality).
- All stats are stored in `localStorage` on the device; no account needed.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # cube engine, both solvers (1500 scrambles each), algorithms and scanner tests
npm run build
```

## Code map

| Path | What |
| --- | --- |
| `src/lib/cube/model.ts` | Sticker model, moves as slot permutations, notation parser |
| `src/lib/cube/validate.ts` | Physical-validity checks |
| `src/lib/cube/beginner.ts` | Layer-by-layer solver (IDA* for the cross, macro search for the last layer) |
| `src/lib/cube/notation.ts` | Move descriptions and notation guide |
| `src/lib/cube/algorithms.ts` | Algorithm library with recognition hints |
| `src/components/CubeView.tsx` | Three.js cube renderer and move animation |
| `src/components/InputScreen.tsx` | Face painter |
| `src/components/SolvePlayer.tsx` | Teaching player |
| `src/lib/scan/color.ts` | Colour spaces, cell sampling, live guesses |
| `src/lib/scan/classify.ts` | Whole-cube colour classification and repair |
| `src/components/ScanModal.tsx` | Camera scanner UI |
| `src/components/LastLayerDiagram.tsx` | OLL/PLL top-view diagrams |
| `src/components/AlgorithmsApp.tsx` | Algorithm library, player and quiz |

## Roadmap

1. ~~Camera scanning~~ ✓
2. ~~Intermediate: 4-look last layer~~ ✓
3. ~~Advanced~~ ✓: full CFOP (F2L, 57 OLL, 21 PLL)
4. ~~Master~~ ✓: optimal ~20-move solutions, timer and practice
