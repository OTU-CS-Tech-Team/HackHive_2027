# Year-room 3D asset credits

GLB props live in `/public/museum/props/` and are loaded by `PropModel.tsx`.
Basis transcoder files are self-hosted under `/public/museum/basis/`.

## Shipped models (tevy.dev, CC0 1.0)

All of these are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) — no attribution required, listed for provenance.

| File | Model | Source |
| --- | --- | --- |
| `rope.glb` | Brass Rope Barrier | https://tevy.dev/models/brass-rope-barrier |
| `trophy.glb` | Gold Cup Trophy | https://tevy.dev/models/gold-cup-trophy |
| `bench.glb` | Gallery Bench | https://tevy.dev/models/gallery-bench |
| `glass_case.glb` | Glass Table Display Case | https://tevy.dev/models/glass-table-display-case |
| `glass_tall.glb` | Tall Glass Display Case | https://tevy.dev/models/tall-glass-display-case |
| `banner.glb` | Crimson Hanging Banner | https://tevy.dev/models/crimson-hanging-banner |
| `plant.glb` | Potted Aspidistra | https://tevy.dev/models/potted-aspidistra |
| `plant2.glb` | Snake Plant in Concrete Pot | https://tevy.dev/models/snake-plant-in-concrete-pot |
| `bust.glb` | Marble Torso Sculpture | https://tevy.dev/models/marble-torso-sculpture |
| `sculpture.glb` | Bronze Ribbon Sculpture | https://tevy.dev/models/bronze-ribbon-sculpture |
| `doorway.glb` | Gallery Doorway Wall | https://tevy.dev/models/gallery-doorway-wall |
| `arch.glb` | Great Hall Arched Doorway | https://tevy.dev/models/great-hall-arched-doorway |

Arch stone colour is a procedural tint applied in `RoomProps` (no separate texture asset).

## Procedural stand-ins

Walls, floors (canvas marble / gloss-black tile), light strips, wall sconces, chandelier, marble/tech pedestals, the armillary rings, the 2026 arched light-strip portal, and coded bronze-frame vitrines are built in code (Three.js primitives / canvas textures).

## Painting posters

Project pages and 3D paintings resolve posters via `poster.ts`: local `/museum/projects/*` when present, otherwise YouTube `hqdefault`.

## Poly.pizza originals (not fetched)

The brief also listed Poly.pizza assets. Downloads require an API key from this environment, so tevy.dev CC0 equivalents / procedural stand-ins were used instead.
