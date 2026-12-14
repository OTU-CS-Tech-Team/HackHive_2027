/**
 * HackHive Museum — three-room selection + reusable room template.
 *
 * ## Public API (for phase-2 year / painting views)
 *
 * ### Selection screen
 * - `ThreeRoomsScreen` — full-viewport year picker. Mount after the opening
 *   frame. Room links go to `/hackhive/archive/{year}` (those routes ship in
 *   a separate PR and 404 until then).
 *
 * ### Room template
 * - `MuseumRoom` — one cutaway dollhouse room. Pass:
 *   - `theme: RoomTheme` — colours, glow, style (`grand` | `classic` | `modern`)
 *   - `paintings: RoomPainting[]` — year banner + project frames
 *   - `lifted?` — hover lift on the selection screen
 *   - `compact?` — fewer props / lighter GPU for phones
 *   - `position` / `scale` — place in a parent scene
 *   - `children` — optional overlays / hit meshes for later interactions
 *
 * ### Config helpers
 * - `ROOM_THEMES` / `ROOM_ORDER` / `ROOM_LAYOUT` — per-year looks + Figma slots
 * - `paintingsForYear(collections, year)` — banner + 2–3 projects from archive data
 * - `ROOM_WORLD` — shared-canvas world poses for the three rooms
 * - `useRoomCameraTarget(year)` — suggested single-room camera framing to
 *   extend with orbit / zoom in phase 2 (selection screen keeps rooms still)
 *
 * ### Credits
 * - `MUSEUM_MODEL_CREDITS` — every model / coded stand-in with author, URL, licence
 *
 * The selection screen uses one shared R3F canvas (lazy-loaded). Phase-2 can
 * remount `MuseumRoom` alone inside an orbiting canvas without changing themes.
 */

export { default as ThreeRoomsScreen } from "./ThreeRoomsScreen";
export { MuseumRoom, type MuseumRoomProps } from "./MuseumRoom";
export { default as RoomsCanvas, ROOM_WORLD, useRoomCameraTarget, useCompactRooms } from "./RoomsCanvas";
export { paintingsForYear, type RoomPainting } from "./paintings";
export {
  ROOM_THEMES,
  ROOM_ORDER,
  ROOM_LAYOUT,
  ACCENT_LIME,
  type MuseumYear,
  type RoomTheme,
} from "./roomThemes";
export { MUSEUM_MODEL_CREDITS, type ModelCredit } from "./modelCredits";
