/**
 * HackHive Museum — three-room selection, year rooms, painting pages.
 *
 * ## Deep links (for Jiwoo’s opening menu)
 * - 2024 → `/hackhive/archive?year=2024`
 * - 2025 → `/hackhive/archive?year=2025`
 * - 2026 → `/hackhive/archive?year=2026`
 * - Painting → `/hackhive/archive?year=2024&project=<project-id>`
 * - Selection → `/hackhive/archive`
 *
 * ## Public API
 * - `MuseumFlow` — URL-driven selection → year view → painting page
 * - `ThreeRoomsScreen` — year picker (still rooms, hover lift)
 * - `YearRoomView` — single room with clamped orbit / zoom
 * - `PaintingPage` — ornate frame + project copy / links
 * - `MuseumRoom` — reusable cutaway template (`theme`, `paintings`, `compact`,
 *   `interactivePaintings`, `onPaintingSelect`, `position` / `scale`)
 * - `ROOM_THEMES` / `paintingsForYear` / `selectionPaintingsForYear`
 * - `useRoomCameraTarget(year)` / `ClampedOrbit` — orbit helpers
 * - `MUSEUM_YEAR_HREF` / `museumYearHref` / `museumProjectHref`
 * - `MUSEUM_MODEL_CREDITS`
 */

export { default as MuseumFlow } from "./MuseumFlow";
export { default as ThreeRoomsScreen } from "./ThreeRoomsScreen";
export { default as YearRoomView } from "./YearRoomView";
export { default as PaintingPage } from "./PaintingPage";
export { MuseumRoom, type MuseumRoomProps } from "./MuseumRoom";
export { default as RoomsCanvas, ROOM_WORLD, useRoomCameraTarget, useCompactRooms } from "./RoomsCanvas";
export { ClampedOrbit } from "./ClampedOrbit";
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
export {
  MUSEUM_YEAR_HREF,
  museumYearHref,
  museumProjectHref,
  museumSelectionHref,
  parseMuseumYear,
} from "./museumNav";
export { MUSEUM_MODEL_CREDITS, type ModelCredit } from "./modelCredits";
