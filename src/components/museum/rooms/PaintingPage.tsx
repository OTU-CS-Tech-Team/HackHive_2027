"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { HackHiveProject } from "@/types/hackhive";
import { museumYearHref } from "./museumNav";
import { projectPaintingImage } from "./paintings";
import { ROOM_THEMES, type MuseumYear } from "./roomThemes";
import styles from "./PaintingPage.module.css";

export type PaintingPageProps = {
  year: MuseumYear;
  project: HackHiveProject;
};

export default function PaintingPage({ year, project }: PaintingPageProps) {
  return <PaintingPageInner key={project.id} year={year} project={project} />;
}

function PaintingPageInner({ year, project }: PaintingPageProps) {
  const theme = ROOM_THEMES[year];
  const titleId = useId();
  const backHref = museumYearHref(year);
  const image = projectPaintingImage(project);
  const [playing, setPlaying] = useState(false);
  const playRef = useRef<HTMLButtonElement>(null);
  const tint = year === 2025 ? "navy" : year === 2026 ? "grey" : "dark";

  useEffect(() => {
    playRef.current?.focus();
  }, []);

  return (
    <section
      className={styles.page}
      data-tint={tint}
      style={{ ["--accent" as string]: theme.accent, ["--glow" as string]: theme.glow }}
      aria-labelledby={titleId}
    >
      <Link href={backHref} className={styles.back} replace>
        ← Back
      </Link>

      <div className={styles.layout}>
        <div className={styles.frameCol}>
          <div className={styles.frame} role="img" aria-label={`${project.title} painting`}>
            <div className={styles.mat}>
              {playing && project.youtubeId ? (
                <iframe
                  className={styles.embed}
                  src={`https://www.youtube-nocookie.com/embed/${project.youtubeId}?autoplay=1&rel=0`}
                  title={`${project.title} demo video`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : image ? (
                <div className={styles.posterWrap}>
                  <Image
                    src={image}
                    alt=""
                    fill
                    unoptimized
                    sizes="(max-width: 900px) 90vw, 42vw"
                    className={styles.poster}
                  />
                  {project.youtubeId ? (
                    <button
                      ref={playRef}
                      type="button"
                      className={styles.play}
                      onClick={() => setPlaying(true)}
                      aria-label={`Play ${project.title} demo video`}
                    >
                      <span aria-hidden="true">▶</span>
                      <span>Play demo</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className={styles.fallback} aria-hidden="true">
                  {project.title}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={styles.copyCol}>
          <div className={styles.titleBox}>
            <h1 id={titleId} className={styles.title}>
              {project.title}
            </h1>
            {project.team ? <p className={styles.team}>{project.team}</p> : null}
            {project.award ? <p className={styles.award}>{project.award}</p> : null}
          </div>

          <div className={styles.detailBox}>
            <p className={styles.description}>{project.description}</p>
            {project.techStack?.length ? (
              <p className={styles.tech}>
                <span className={styles.techLabel}>Technologies</span>
                {project.techStack.join(" · ")}
              </p>
            ) : null}
            <p className={styles.links}>
              {project.youtubeId ? (
                <button type="button" className={styles.linkBtn} onClick={() => setPlaying(true)}>
                  Demo video
                </button>
              ) : null}
              {project.githubUrl ? (
                <a href={project.githubUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>
                  GitHub
                </a>
              ) : null}
              {project.devpostUrl ? (
                <a href={project.devpostUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>
                  Devpost
                </a>
              ) : null}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
