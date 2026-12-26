import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_MAX_ATTEMPTS,
  parseMuseumSource,
  SOURCE_REPOSITORY,
  syncMuseum,
} from '../scripts/sync-museum.mjs';

const commit = 'a'.repeat(40);
const project = {
  id: 'shared-project', title: 'Shared project', description: 'A demo from CS Club.',
  year: 2026, thumbnail: '/projects/shared-project.png', youtubeId: 'TcK3JO73CKs',
  rotation: -4.5, attachment: 'pin', annotation: { text: 'Winner', ink: 'red' },
};

function source(projects = [project], years = [2026]) {
  return `import type { HackHiveProject } from '@/types/hackhive';
    export const ARCHIVE_YEARS = ${JSON.stringify(years)} as const;
    export const hackhiveProjects: HackHiveProject[] = ${JSON.stringify(projects)};`;
}

function existingOutput(overrides: Record<string, unknown> = {}) {
  return {
    source: { repository: SOURCE_REPOSITORY, commit, path: 'src/data/hackhive.ts' },
    years: [2026],
    projects: [{
      id: 'shared-project',
      title: 'Shared project',
      description: 'A demo from CS Club.',
      year: 2026,
      thumbnail: '/museum/projects/shared-project.png',
      youtubeId: 'TcK3JO73CKs',
    }],
    ...overrides,
  };
}

const directories: string[] = [];
async function testDirectory() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'hackhive-museum-test-'));
  directories.push(directory);
  return directory;
}

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    if (!path.resolve(directory).startsWith(path.join(os.tmpdir(), 'hackhive-museum-test-'))) {
      throw new Error('Unexpected museum test cleanup path.');
    }
    await rm(directory, { recursive: true, force: true });
  }
});

describe('CS Club museum content', () => {
  it('shares content while excluding CS Club presentation fields', () => {
    const content = parseMuseumSource(source());
    expect(content.projects[0]).toEqual({
      id: project.id, title: project.title, description: project.description,
      year: 2026, thumbnail: project.thumbnail, youtubeId: project.youtubeId,
    });
  });

  it('picks up new source projects and years without a local data edit', () => {
    const content = parseMuseumSource(source([
      project, { ...project, id: 'new-project', title: 'New project', year: 2027 },
    ], [2026, 2027]));
    expect(content.years).toEqual([2027, 2026]);
    expect(content.projects.map((entry) => entry.title)).toEqual(['Shared project', 'New project']);
  });

  it('does not evaluate executable expressions in remote source', () => {
    expect(() => parseMuseumSource(source().replace(JSON.stringify([project]), 'runRemoteCode()')))
      .toThrow(/literal values/);
  });

  it('rejects malformed data and asset paths outside the project directory', () => {
    expect(() => parseMuseumSource(source([{ ...project, title: '' }]))).toThrow();
    expect(() => parseMuseumSource(source([{ ...project, thumbnail: '/projects/../../secret.png' }]))).toThrow();
    expect(() => parseMuseumSource('export const ARCHIVE_YEARS = [')).toThrow(/invalid TypeScript/);
  });

  it('rejects ambiguous or inconsistent collections', () => {
    expect(() => parseMuseumSource(source([project, project]))).toThrow(/Duplicate project/);
    expect(() => parseMuseumSource(source([project], [2026, 2026]))).toThrow(/Duplicate archive/);
    expect(() => parseMuseumSource(source([project], [2025]))).toThrow(/missing from ARCHIVE_YEARS/);
  });

  it('syncs content and images from the same upstream commit into generated files', async () => {
    const root = await testDirectory();
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/src/data/hackhive.ts')) return new Response(source());
      if (url.endsWith('/public/projects/shared-project.png')) return new Response('test-image');
      throw new Error(`Unexpected URL: ${url}`);
    });
    await syncMuseum({ root, fetcher, resolveCommit: async () => commit, sleep: async () => {} });
    const content = JSON.parse(await readFile(path.join(root, 'src/data/generated/hackhive.json'), 'utf8'));
    expect(content.source).toEqual({ repository: SOURCE_REPOSITORY, commit, path: 'src/data/hackhive.ts' });
    expect(content.projects[0].thumbnail).toBe('/museum/projects/shared-project.png');
    expect(await readFile(path.join(root, 'public/museum/projects/shared-project.png'), 'utf8')).toBe('test-image');
    expect(fetcher.mock.calls.map(([url]) => String(url)))
      .toEqual([
        `https://raw.githubusercontent.com/${SOURCE_REPOSITORY}/${commit}/src/data/hackhive.ts`,
        `https://raw.githubusercontent.com/${SOURCE_REPOSITORY}/${commit}/public/projects/shared-project.png`,
      ]);
  });

  it('retries transient 503 responses and succeeds on a later attempt', async () => {
    const root = await testDirectory();
    let dataAttempts = 0;
    const delays: number[] = [];
    const sleep = async (ms: number) => {
      delays.push(ms);
    };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/src/data/hackhive.ts')) {
        dataAttempts += 1;
        if (dataAttempts < 3) return new Response('upstream unavailable', { status: 503 });
        return new Response(source());
      }
      if (url.endsWith('/public/projects/shared-project.png')) return new Response('test-image');
      throw new Error(`Unexpected URL: ${url}`);
    });

    const content = await syncMuseum({
      root,
      fetcher,
      resolveCommit: async () => commit,
      sleep,
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
      baseDelayMs: 10,
    });

    expect(content.projects).toHaveLength(1);
    expect(dataAttempts).toBe(3);
    expect(delays).toEqual([10, 20]);
    expect(await readFile(path.join(root, 'public/museum/projects/shared-project.png'), 'utf8')).toBe('test-image');
  });

  it('falls back to existing generated output after transient retries are exhausted', async () => {
    const root = await testDirectory();
    const generated = path.join(root, 'src/data/generated');
    const previous = existingOutput();
    await mkdir(generated, { recursive: true });
    await writeFile(path.join(generated, 'hackhive.json'), `${JSON.stringify(previous, null, 2)}\n`);
    const warn = vi.fn();
    const sleep = vi.fn(async () => {});
    const fetcher = vi.fn(async () => new Response('upstream unavailable', { status: 503 }));

    const content = await syncMuseum({
      root,
      fetcher,
      resolveCommit: async () => commit,
      sleep,
      warn,
      maxAttempts: 3,
      baseDelayMs: 5,
    });

    expect(content).toEqual(previous);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/Falling back to existing src\/data\/generated\/hackhive\.json/));
    expect(await readFile(path.join(generated, 'hackhive.json'), 'utf8'))
      .toBe(`${JSON.stringify(previous, null, 2)}\n`);
  });

  it('still fails when retries are exhausted and no usable fallback exists', async () => {
    const root = await testDirectory();
    const sleep = vi.fn(async () => {});
    const fetcher = vi.fn(async () => new Response('upstream unavailable', { status: 503 }));

    await expect(syncMuseum({
      root,
      fetcher,
      resolveCommit: async () => commit,
      sleep,
      maxAttempts: 3,
      baseDelayMs: 5,
    })).rejects.toThrow(/Museum sync failed \(503\)/);

    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('fails on missing upstream assets without replacing the previous dataset', async () => {
    const root = await testDirectory();
    const generated = path.join(root, 'src/data/generated');
    await mkdir(generated, { recursive: true });
    await writeFile(path.join(generated, 'hackhive.json'), 'last good dataset');
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/src/data/hackhive.ts')) return new Response(source());
      return new Response('missing', { status: 404 });
    });
    await expect(syncMuseum({
      root, fetcher, resolveCommit: async () => commit, sleep: async () => {},
    })).rejects.toThrow(/404/);
    expect(await readFile(path.join(generated, 'hackhive.json'), 'utf8')).toBe('last good dataset');
  });
});
