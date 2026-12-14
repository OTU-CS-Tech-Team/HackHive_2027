import HackHiveMuseum from '@/components/museum/HackHiveMuseum';
import ThreeRoomsScreen from '@/components/museum/rooms/ThreeRoomsScreen';
import { getArchiveCollections } from '@/data/hackhive';

export const metadata = {
  title: 'HackHive Museum',
  description: 'Explore the HackHive universe. Project constellations from 2026, 2025, and 2024.',
};

export default function HackHiveArchivePage() {
  const collections = getArchiveCollections();
  return (
    <main className="pt-16">
      {/* Opening / hero frame mounts above this in a separate PR. */}
      <ThreeRoomsScreen collections={collections} />
      <HackHiveMuseum collections={collections} />
    </main>
  );
}
