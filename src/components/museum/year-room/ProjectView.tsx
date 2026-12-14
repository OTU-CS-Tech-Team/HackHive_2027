"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { PageStyle } from "@/components/PageStyle";
import { MUSEUM_NAVBAR_CSS } from "./museumNavbar";
import { ProjectFrameShell } from "./ProjectFrames";
import { isStubPoster, isStubPosterBytes, posterCandidates } from "./poster";
import { YEAR_THEMES, type ArchiveYear } from "./themes";
import styles from "./year-room.module.css";

function sampleImage(img: HTMLImageElement) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 36;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, 48, 36);
    return { data: ctx.getImageData(0, 0, 48, 36).data, width: 48, height: 36 };
  } catch {
    // Cross-origin images without CORS taint the canvas.
    return undefined;
  }
}

async function looksLikeStub(img: HTMLImageElement, src: string) {
  const sample = sampleImage(img);
  if (isStubPoster({ width: img.naturalWidth, height: img.naturalHeight }, sample)) return true;
  try {
    const response = await fetch(src, { mode: "cors" });
    if (!response.ok) return true;
    const bytes = (await response.arrayBuffer()).byteLength;
    return isStubPosterBytes(bytes);
  } catch {
    return false;
  }
}

function ProjectPoster({
  project,
  theme,
}: {
  project: HackHiveProject;
  theme: (typeof YEAR_THEMES)[ArchiveYear];
}) {
  const candidates = useMemo(() => posterCandidates(project), [project]);
  const [srcIndex, setSrcIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const image = candidates[srcIndex];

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

  return (
    <>
      {image ? (
        <Image
          key={image}
          className={styles.poster}
          src={image}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 860px) 90vw, 420px"
          priority
          onError={() => setSrcIndex((i) => i + 1)}
          onLoadingComplete={(img) => {
            void looksLikeStub(img, image).then((stub) => {
              if (stub) setSrcIndex((i) => i + 1);
            });
          }}
        />
      ) : (
        <div className={styles.posterFallback} style={{ background: theme.wallAccent, color: theme.frame }}>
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
