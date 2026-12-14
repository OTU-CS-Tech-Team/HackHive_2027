"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { MUSEUM_NAVBAR_CSS } from "./museumNavbar";
import { ProjectFrameShell } from "./ProjectFrames";
import { isStubPosterBytes, posterCandidates } from "./poster";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import { youtubePlaybackKey } from "./youtubePlayback";
import styles from "./year-room.module.css";

/** Same Devpost mark used on the homepage Polaroids caption. */
function DevpostIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.002 1.61 0 12.004 6.002 22.39h11.996L24 12.004 17.998 1.61zm1.593 4.084h3.947c3.605 0 6.276 1.695 6.276 6.31 0 4.436-3.21 6.302-6.456 6.302H7.595zm2.517 2.449v7.714h1.241c2.646 0 3.862-1.55 3.862-3.861.009-2.569-1.096-3.853-3.767-3.853z"
      />
    </svg>
  );
}

/** Same GitHub mark used on the homepage Polaroids caption. */
function GithubIcon() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}

/**
 * Resolve a usable poster URL without canvas sampling (YouTube CORS taints getImageData).
 * Remount via `key` when candidates change.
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
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const stopPlayback = () => {
    const iframe = iframeRef.current;
    if (iframe) {
      // Blank the src before unmount so YouTube audio cannot keep playing.
      iframe.src = "about:blank";
    }
    setPlaying(false);
  };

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
      stopPlayback();
    };
  }, [candidates]);

  // Stop audio on Back / route change / unmount while the iframe is mounted.
  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  const playbackKey = youtubePlaybackKey(project.youtubeId, playing);
  if (playbackKey && project.youtubeId) {
    return (
      <iframe
        key={playbackKey}
        ref={iframeRef}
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
        // Native img: Next/Image fill can leave letterboxing when object-fit races layout.
        // eslint-disable-next-line @next/next/no-img-element -- museum posters must crop-cover the frame
        <img
          key={resolved}
          className={styles.poster}
          src={resolved}
          alt=""
          decoding="async"
          onError={() => setBroken(true)}
        />
      ) : showFallback ? (
        <div className={styles.posterFallback} style={{ background: theme.wallAccent, color: theme.frame }}>
          <span className={styles.posterFallbackTitle}>{project.title}</span>
        </div>
      ) : (
        <div className={styles.posterFallback} style={{ background: theme.wallAccent }} aria-hidden />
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
  // Project pages always use landscape frames (Figma p20/p33/p48).
  const frameStyle =
    theme.frameStyle === "thin-bronze"
      ? "thin-bronze"
      : theme.frameStyle === "ornate-portrait"
        ? "ornate-portrait"
        : "ornate-landscape";

  return (
    <main
      className={styles.projectPage}
      style={
        {
          background: theme.projectBg,
          "--placard-ink": theme.frame,
          "--placard-muted": "rgba(245, 240, 228, 0.72)",
          "--placard-chip": theme.wallAccent,
        } as CSSProperties
      }
    >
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
          <ProjectFrameShell style={frameStyle}>
            <ProjectPoster key={project.id} project={project} theme={theme} />
          </ProjectFrameShell>
        </div>

        <aside className={styles.placard} aria-label={`${project.title} details`}>
          <p className={styles.placardEyebrow} style={{ color: theme.frame }}>
            {theme.label}
          </p>
          <h1 className={styles.placardTitle}>{project.title}</h1>
          {project.team ? <p className={styles.placardTeam}>{project.team}</p> : null}
          {project.award ? <p className={styles.placardAward}>{project.award}</p> : null}
          <p className={styles.placardDescription}>{project.description}</p>
          {project.techStack && project.techStack.length > 0 ? (
            <div className={styles.chips} aria-label="Technologies">
              {project.techStack.map((tech) => (
                <span key={tech} className={styles.chip} style={{ borderColor: `${theme.frame}88` }}>
                  {tech}
                </span>
              ))}
            </div>
          ) : null}
          {(project.githubUrl || project.devpostUrl) && (
            <div className={styles.links}>
              {project.githubUrl ? (
                <a className={styles.projectLink} href={project.githubUrl} target="_blank" rel="noreferrer">
                  <GithubIcon />
                  GitHub
                </a>
              ) : null}
              {project.devpostUrl ? (
                <a className={styles.projectLink} href={project.devpostUrl} target="_blank" rel="noreferrer">
                  <DevpostIcon />
                  Devpost
                </a>
              ) : null}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
