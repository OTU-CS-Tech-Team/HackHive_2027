import { Suspense } from 'react';
import HackHiveMuseum from '@/components/museum/HackHiveMuseum';
import MuseumOpening from '@/components/museum/MuseumOpening';
import { getArchiveCollections } from '@/data/hackhive';

export const metadata = {
  title: 'HackHive Museum',
  description: 'Explore the HackHive universe. Project constellations from 2026, 2025, and 2024.',
};

type PageProps = {
  searchParams: Promise<{ menu?: string | string[] }>;
};

async function MuseumOpeningFromParams({
  searchParams,
}: {
  searchParams: PageProps['searchParams'];
}) {
  const params = await searchParams;
  return <MuseumOpening menuConcept={params.menu} />;
}

export default function HackHiveArchivePage({ searchParams }: PageProps) {
  return (
    <main>
      {/* Dev-only ?menu=spotlight|tickets|hive concepts; Suspense keeps the route prerenderable. */}
      <Suspense fallback={<MuseumOpening />}>
        <MuseumOpeningFromParams searchParams={searchParams} />
      </Suspense>
      <div id="hackhive-museum">
        <HackHiveMuseum collections={getArchiveCollections()} />
      </div>
    </main>
  );
}
