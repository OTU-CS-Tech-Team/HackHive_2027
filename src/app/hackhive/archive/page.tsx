import ThreeRoomsScreen from '@/components/museum/rooms/ThreeRoomsScreen';
import { getArchiveCollections } from '@/data/hackhive';

export const metadata = {
  title: 'HackHive Museum',
  description: 'Explore the HackHive universe. Project constellations from 2026, 2025, and 2024.',
};

export default function HackHiveArchivePage() {
  const collections = getArchiveCollections();
  return (
    <main>
      {/* Opening / hero frame mounts above this in a separate PR.
          ThreeRoomsScreen owns the 64px navbar offset so its gradient
          runs full-bleed behind the transparent museum navbar. */}
      <ThreeRoomsScreen collections={collections} />
    </main>
  );
}
