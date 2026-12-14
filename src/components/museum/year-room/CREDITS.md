# Year-room 3D asset credits

GLB props live in `/public/museum/props/` and are loaded by `PropModel.tsx`.

## Shipped models (tevy.dev, CC0 1.0)

All of these are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) — no attribution required, listed for provenance.

| File | Model | Source |
| --- | --- | --- |
| `rope.glb` | Brass Rope Barrier | https://tevy.dev/models/brass-rope-barrier |
| `sconce.glb` | Brass Wall Sconce | https://tevy.dev/models/brass-wall-sconce |
| `trophy.glb` | Gold Cup Trophy | https://tevy.dev/models/gold-cup-trophy |
| `bench.glb` | Gallery Bench | https://tevy.dev/models/gallery-bench |
| `glass_case.glb` | Glass Table Display Case | https://tevy.dev/models/glass-table-display-case |
| `glass_tall.glb` | Tall Glass Display Case | https://tevy.dev/models/tall-glass-display-case |
| `banner.glb` | Crimson Hanging Banner | https://tevy.dev/models/crimson-hanging-banner |
| `plant.glb` | Potted Aspidistra | https://tevy.dev/models/potted-aspidistra |
| `plant2.glb` | Snake Plant in Concrete Pot | https://tevy.dev/models/snake-plant-in-concrete-pot |
| `plinth.glb` | White Display Plinth | https://tevy.dev/models/white-display-plinth |
| `bust.glb` | Marble Torso Sculpture | https://tevy.dev/models/marble-torso-sculpture |
| `lamp.glb` | Dome Pendant Lamp | https://tevy.dev/models/dome-pendant-lamp |
| `sculpture.glb` | Bronze Ribbon Sculpture | https://tevy.dev/models/bronze-ribbon-sculpture |
| `doorway.glb` | Gallery Doorway Wall | https://tevy.dev/models/gallery-doorway-wall |
| `arch.glb` | Great Hall Arched Doorway | https://tevy.dev/models/great-hall-arched-doorway |

## Procedural stand-ins

Walls, floors, light strips, track spot fixtures, and the armillary rings are built in code (Three.js primitives / canvas textures).

## Painting posters

Local YouTube `hqdefault` copies live in `/public/museum/thumbs/<youtubeId>.jpg`. The `/api/museum-thumb/[id]` route remains as a CORS-safe fallback.

## Poly.pizza originals (not fetched)

The brief also listed Poly.pizza / Sketchfab assets. Poly.pizza downloads require an API key from this environment, so tevy.dev CC0 equivalents were used instead (no CC-BY attribution required for the shipped set). Original references remain useful if someone swaps assets later:

Trophy, pedestal, chandelier, arch, painting frame, bust, sconce, banner, Modular Dungeons Pack, bench, plants (poly.pizza); brass rope barrier (tevy); vitrine + ceiling spotlights (Sketchfab CC-BY).
