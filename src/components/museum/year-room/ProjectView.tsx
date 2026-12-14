"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { MUSEUM_NAVBAR_CSS } from "./museumNavbar";
import { ProjectFrameShell } from "./ProjectFrames";
import { isStubPosterBytes, posterCandidates } from "./poster";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import styles from "./year-room.module.css";

/**
 * Resolve a usable poster URL without canvas sampling (YouTube CORS taints getImageData).
 * Tiny stub JPEGs are rejected via byte size. Remount via `key` when candidates change.
 */
function ProjectPosterMedia({
  candidates,
  project,
  theme,
}: {
  candidates: string[];
  project: HackHiveProject;
  theme: (typeof YEAR_THEMES)[ArchiveYear];
}) {
  const [resolved, setResolved] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [broken, setBroken] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let active = true;

    const tryUrl = async (index: number) => {
      if (!active) return;
      if (index >= candidates.length) {
        setResolved(null);
        setDone(true);
        return;
      }
      const url = candidates[index];
      if (url.startsWith("/")) {
        setResolved(url);
        setDone(true);
        return;
      }
      try {
        const response = await fetch(url, { mode: "cors" });
        if (!active) return;
        if (!response.ok) {
          await tryUrl(index + 1);
          return;
        }
        const bytes = (await response.arrayBuffer()).byteLength;
        if (!active) return;
        if (isStubPosterBytes(bytes)) {
          await tryUrl(index + 1);
          return;
        }
        setResolved(url);
        setDone(true);
      } catch {
        if (active) await tryUrl(index + 1);
      }
    };

    void tryUrl(0);
    return () => {
      active = false;
    };
  }, [candidates]);

  if (playing && project.youtubeId) {
    return (
      <iframe
        className={styles.embed}
        src={`https://www.youtube-nocookie.com/embed/${project.youtubeId}?autoplay=1&rel=0`}
        title={`${project.title} demo`}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    );
  }

  const showFallback = done && (!resolved || broken);

  return (
    <>
      {resolved && !broken ? (
        <Image
          key={resolved}
          className={styles.poster}
          src={resolved}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 860px) 90vw, 420px"
          priority
          onError={() => setBroken(true)}
        />
      ) : showFallback ? (
        <div className={styles.posterFallback} style={{ background: theme.wallAccent, color: theme.frame }}>
          {project.title}
        </div>
      ) : (
        <div className={styles.posterFallback} style={{ background: theme.wallAccent, color: theme.frame }} aria-hidden>
          …
        </div>
      )}
      {project.youtubeId && (
        <button
          type="button"
          className={styles.play}
          onClick={() => setPlaying(true)}
          aria-label={`Play ${project.title} demo`}
        >
          <span className={styles.playIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="m9 5 11 7-11 7Z" fill="currentColor" />
            </svg>
          </span>
        </button>
      )}
    </>
  );
}

function ProjectPoster({
  project,
  theme,
}: {
  project: HackHiveProject;
  theme: (typeof YEAR_THEMES)[ArchiveYear];
}) {
  const candidates = useMemo(() => posterCandidates(project), [project]);
  return (
    <ProjectPosterMedia
      key={candidates.join("|")}
      candidates={candidates}
      project={project}
      theme={theme}
    />
  );
}

export default function ProjectView({
  year,
  project,
}: {
  year: ArchiveYear;
  project: HackHiveProject;
}) {
  const theme = YEAR_THEMES[year];

  return (
    <main className={styles.projectPage} style={{ background: theme.projectBg }}>
      <PageStyle css={MUSEUM_NAVBAR_CSS} />
      <Link
        href={`/hackhive/archive/${year}`}
        className={styles.back}
        aria-label={`Back to ${theme.label} room`}
      >
        <span aria-hidden="true">←</span> Back
      </Link>

      <div className={styles.projectGrid}>
        <div className={styles.frameStage}>
          <ProjectFrameShell style={theme.frameStyle}>
            <ProjectPoster key={project.id} project={project} theme={theme} />
          </ProjectFrameShell>
        </div>

        <div className={styles.side}>
          <section className={styles.nameBox} style={{ background: theme.nameBox }}>
            <h1>{project.title}</h1>
            {project.team ? <p className={styles.team}>{project.team}</p> : null}
            {project.award ? <p className={styles.award}>{project.award}</p> : null}
          </section>

          <section className={styles.detailBox} style={{ background: theme.detailBox }}>
            <p className={styles.description}>{project.description}</p>
            {project.techStack && project.techStack.length > 0 ? (
              <div className={styles.chips} aria-label="Technologies">
                {project.techStack.map((tech) => (
                  <span key={tech} className={styles.chip}>
                    {tech}
                  </span>
                ))}
              </div>
            ) : null}
            {(project.githubUrl || project.devpostUrl) && (
              <div className={styles.links}>
                {project.githubUrl ? (
                  <a className={styles.projectLink} href={project.githubUrl} target="_blank" rel="noreferrer">
                    GitHub
                  </a>
                ) : null}
                {project.devpostUrl ? (
                  <a className={styles.projectLink} href={project.devpostUrl} target="_blank" rel="noreferrer">
                    Devpost
                  </a>
                ) : null}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
