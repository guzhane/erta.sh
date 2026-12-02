# Art style

**Subtle shaded:** light dithered tones behind crisp ink outlines. Two colors everywhere, with three narrow exceptions.

The two colors cover the site's UI and art: the game, the desktop, the pages, icons and the share image. Three deliberate exceptions apply:

1. **Images inside blog posts keep their own colors.** A photo or screenshot in a post is shown as it is, unfiltered, inside
   a 3px ink frame (`img, video` in `src/styles/page.css`). Everything around it stays ink and cream.
2. **Spot-color accents for Miso and her fish biscuits.** Inside the game world only, Miso (`src/game/art/secrets.ts`) and her
   fish biscuits (`src/game/art/treats.ts`) use four named spot colors from `src/game/render/palette.ts`, enforced strictly
   by `src/game/art/sprites.test.ts` and `scripts/shoot.mjs`. All UI and the rest of the world stay strictly ink and cream.
3. **Roke Knoll & _Lookfar_ secret scene.** Stepping past the left edge of the office roof enters a hidden Miyazaki-inspired
   Earthsea sanctuary (`src/game/art/roke.ts`) painted with the curated `ROKE_PALETTE` in `src/game/render/palette.ts`
   (still whole-pixel procedural art with zero anti-aliasing, while the hero stays strictly ink and cream).

|               |           |                                  |
| ------------- | --------- | -------------------------------- |
| Ink           | `#1b1b1b` | Base outline, text, and shadows  |
| Cream         | `#f2ead8` | Base background and highlights   |
| `MISO_GREY`   | `#8c8a86` | Miso's lit coat                  |
| `MISO_SHADE`  | `#636260` | Miso's folded ear tips and rump  |
| `MISO_ORANGE` | `#e07a24` | Miso's awake eyes, biscuit shade |
| `TREAT_GOLD`  | `#f0a944` | Eye catchlight, lit fish biscuit |

## Tones

Tones come from an 8×8 ordered (Bayer) dither: `inked(x, y, tone)` in `src/game/render/dither.ts`, with tone
on a 0–16 scale. Keep it light:

| Use                                          | Tone                              |
| -------------------------------------------- | --------------------------------- |
| Sky wash at the top of the screen            | 2 → 0, fading                     |
| Far mountains, water near the far shore      | 1                                 |
| Near mountains (lit / shadow side)           | 2 / 4                             |
| Ground just under the edge / deeper          | 6 / 4 → 3                         |
| Highlights on solid ink shapes (pine crowns) | 13 (mostly ink, a few cream dots) |

Light comes from the **left**, so slopes and faces that point right sit in shadow.

## Shapes

- Outlines and important objects are solid ink, 1px. Foreground props can be solid ink silhouettes.
- No anti-aliasing, alpha or fractional positions. Round every coordinate.
- Sprites are string grids (`src/game/art/character.ts`). Each key maps to ink or cream in the sprite's palette, except Miso (`src/game/art/secrets.ts`) and her fish biscuits (`src/game/art/treats.ts`), which also use the four spot colors above.
- The setting is Akyaka, Muğla: Gökova Bay, Sakar mountain, red pines.
