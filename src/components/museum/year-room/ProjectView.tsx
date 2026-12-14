"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import styles from "./year-room.module.css";

const NAVBAR_PROJECT = `
html, body { background: #050505; }
html [data-navbar-shell] { background: transparent; color: #f5f5f0; }
html [data-navbar-shell]::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0 0 -16px;
  pointer-events: none;
  background: linear-gradient(#000 0%, #000c 55%, #0000 100%);
}
html [data-navbar-shell] :is(a, summary) { color: #f5f5f0; }
html [data-navbar-shell] nav a:hover { color: #c8f542; }
html [data-navbar-shell] :is(a, button, summary):focus-visible { outline: 2px solid #c8f542; outline-offset: 3px; }
html [data-navbar-shell] [data-nav-cta] { border-radius: 999px; background: #c8f542; color: #1a1a10; }
html [data-navbar-shell] [data-mobile-page-navigation] { background: #050505; }
`;

function poster(project: HackHiveProject) {
  if (project.thumbnail) return project.thumbnail;
  if (project.youtubeId) return `https://img.youtube.com/vi/${project.youtubeId}/hqdefault.jpg`;
  return null;
}

export default function ProjectView({
  year,
  project,
}: {
  year: ArchiveYear;
  project: HackHiveProject;
}) {
  const theme = YEAR_THEMES[year];
  const [playing, setPlaying] = useState(false);
  const image = poster(project);

  useEffect(() => {
    return () => setPlaying(false);
  }, [project.id]);

  const frameClass = [
    styles.frame,
    theme.frameStyle === "ornate-landscape" ? styles.frameLandscape : "",
    theme.frameStyle === "thin-bronze" ? styles.frameThin : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <main className={styles.projectPage} style={{ background: theme.projectBg }}>
      <PageStyle css={NAVBAR_PROJECT} />
      <Link
        href={`/hackhive/archive/${year}`}
        className={styles.back}
        aria-label={`Back to ${theme.label} room`}
      >
        <span aria-hidden="true">←</span> Back
      </Link>

      <div className={styles.projectGrid}>
        <div className={styles.frameStage}>
          <div className={frameClass} aria-label={`${project.title} framed artwork`}>
            <div className={styles.frameInner}>
              {playing && project.youtubeId ? (
                <iframe
                  className={styles.embed}
                  src={`https://www.youtube-nocookie.com/embed/${project.youtubeId}?autoplay=1&rel=0`}
                  title={`${project.title} demo`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : (
                <>
                  {image ? (
                    <Image
                      className={styles.poster}
                      src={image}
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 860px) 90vw, 420px"
                      priority
                    />
                  ) : (
                    <div
                      className={styles.poster}
                      style={{
                        display: "grid",
                        placeItems: "center",
                        background: theme.wallAccent,
                        color: theme.frame,
                        padding: "1.5rem",
                        textAlign: "center",
                        fontSize: "1.25rem",
                      }}
                    >
                      {project.title}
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
              )}
            </div>
          </div>
        </div>

        <div className={styles.side}>
          <section className={styles.nameBox} style={{ background: theme.nameBox }}>
            <h1>{project.title}</h1>
            {project.team && <p className={styles.team}>{project.team}</p>}
            {project.award && !project.team && <p className={styles.team}>{project.award}</p>}
            {project.award && project.team && <p className={styles.team}>{project.award}</p>}
          </section>

          <section className={styles.detailBox} style={{ background: theme.detailBox }}>
            <p className={styles.description}>{project.description}</p>
            {project.techStack && project.techStack.length > 0 && (
              <div className={styles.chips} aria-label="Technologies">
                {project.techStack.map((tech) => (
                  <span key={tech} className={styles.chip}>
                    {tech}
                  </span>
                ))}
              </div>
            )}
            <div className={styles.links}>
              {project.githubUrl && (
                <a className={styles.projectLink} href={project.githubUrl} target="_blank" rel="noreferrer">
                  GitHub
                </a>
              )}
              {project.devpostUrl && (
                <a className={styles.projectLink} href={project.devpostUrl} target="_blank" rel="noreferrer">
                  Devpost
                </a>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
