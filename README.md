# rulve

**rubik's + solve** — enter your scrambled Rubik's cube, watch it solve on a 3D cube, and learn every step.

## Version 1

- **Cube input**: paint the 6 faces (tap or drag), with hold-instructions, neighbour-colour hints and a live 3D preview.
- **Validation**: sticker counts, impossible pieces, twisted corners, flipped edges and swapped pieces, with the problem stickers highlighted.
- **Beginner (layer-by-layer) solver** that produces teachable steps: white cross → white corners → middle layer → yellow cross → yellow edges → yellow corner positions → yellow corner twists.
- **Step-by-step player**: animated 3D moves, highlights the pieces each step is about, plain-English move descriptions, speed control, keyboard shortcuts (←/→ move, Shift+←/→ step, Space play).
- Works on phones; runs fully in the browser, with no backend.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # cube engine + solver tests (1500 random scrambles)
npm run build
```

## Code map

| Path | What |
| --- | --- |
| `src/lib/cube/model.ts` | Sticker model, moves as slot permutations, notation parser |
| `src/lib/cube/validate.ts` | Physical-validity checks |
| `src/lib/cube/beginner.ts` | Layer-by-layer solver (IDA* for the cross, macro search for the last layer) |
| `src/lib/cube/notation.ts` | Move descriptions and notation guide |
| `src/components/CubeView.tsx` | Three.js cube renderer and move animation |
| `src/components/InputScreen.tsx` | Face painter |
| `src/components/SolvePlayer.tsx` | Teaching player |

## Roadmap

1. Camera scanning (colour detection plus tap-to-fix)
2. Intermediate: 4-look last layer
3. Advanced: full CFOP (F2L, 57 OLL, 21 PLL)
4. Master: optimal ~20-move solutions, timer and practice
