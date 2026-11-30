# Art style

**Subtle shaded:** light dithered tones behind crisp ink outlines. Two colors, nothing else.

|       |           |
| ----- | --------- |
| Ink   | `#1b1b1b` |
| Cream | `#f2ead8` |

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
- Sprites are string grids (`src/game/art/character.ts`). Each key maps to ink or cream in the sprite's palette.
- The setting is Akyaka, Muğla: Gökova Bay, Sakar mountain, red pines.
