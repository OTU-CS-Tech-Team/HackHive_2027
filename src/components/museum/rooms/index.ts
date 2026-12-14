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
 * - `MuseumRoom` / `ROOM_SIZE` — cutaway dollhouse
 * - `ROOM_THEMES` / `ROOM_ORDER` / `ROOM_LAYOUT` / `ROOM_WORLD`
 * - `selectionPaintingsForYear` / `paintingsForYear`
 * - `MUSEUM_YEAR_HREF` / `museumYearHref`
 * - `MUSEUM_MODEL_CREDITS`
 *
 * Selection uses one lazy R3F canvas (`frameloop="demand"`), room-mesh raycasts
 * for pointer hits, and reduced-motion stills with real year links.
 */

export { default as ThreeRoomsScreen } from "./ThreeRoomsScreen";
export { MuseumRoom, ROOM_SIZE, type MuseumRoomProps } from "./MuseumRoom";
export { default as RoomsCanvas, ROOM_WORLD, clusterWorldBox } from "./RoomsCanvas";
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
  type MuseumYear,
  type RoomTheme,
} from "./roomThemes";
export { MUSEUM_YEAR_HREF, museumYearHref } from "./museumNav";
export { MUSEUM_MODEL_CREDITS, type ModelCredit } from "./modelCredits";
