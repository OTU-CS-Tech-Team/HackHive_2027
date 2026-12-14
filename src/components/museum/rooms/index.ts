/**
 * HackHive Museum — three-room selection + reusable room template.
 *
 * ## Deep links (Jiwoo’s opening menu + cube clicks)
 * - 2024 → `/hackhive/archive/2024`
 * - 2025 → `/hackhive/archive/2025`
 * - 2026 → `/hackhive/archive/2026`
 * Year routes are owned by a separate PR — this package only links to them.
 *
 * ## Public API for the year-room teammate
 * - `MuseumRoom` — cutaway dollhouse (`theme`, `paintings`, `lifted?`, `compact?`,
 *   `interactivePaintings?`, `onPaintingSelect?`, `position` / `scale`, `children`)
 * - `ROOM_THEMES` / `ROOM_ORDER` / `ROOM_LAYOUT` — per-year colours + Figma slots
 * - `selectionPaintingsForYear` / `paintingsForYear` — banner + 2–3 preview projects
 * - `ROOM_WORLD` + `useRoomCameraTarget(year)` — world pose + suggested camera
 *   framing to extend with orbit in the year-route PR
 * - `MUSEUM_YEAR_HREF` / `museumYearHref`
 * - `MUSEUM_MODEL_CREDITS`
 *
 * Selection screen keeps rooms still (hover lift only) on one lazy R3F canvas.
 */

export { default as ThreeRoomsScreen } from "./ThreeRoomsScreen";
export { MuseumRoom, type MuseumRoomProps } from "./MuseumRoom";
export { default as RoomsCanvas, ROOM_WORLD, useRoomCameraTarget, useCompactRooms } from "./RoomsCanvas";
export {
  paintingsForYear,
  selectionPaintingsForYear,
  paintingLayouts,
  projectPaintingImage,
  type RoomPainting,
  type PaintingSlot,
} from "./paintings";
export {
  ROOM_THEMES,
  ROOM_ORDER,
  ROOM_LAYOUT,
  ACCENT_LIME,
  type MuseumYear,
  type RoomTheme,
} from "./roomThemes";
export { MUSEUM_YEAR_HREF, museumYearHref, parseMuseumYear } from "./museumNav";
export { MUSEUM_MODEL_CREDITS, type ModelCredit } from "./modelCredits";
