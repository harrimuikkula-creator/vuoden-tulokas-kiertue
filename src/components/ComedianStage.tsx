"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import InstagramEmbed from "@/components/InstagramEmbed";
import TrackedClip from "@/components/TrackedClip";
import TrackedLink from "@/components/TrackedLink";
import {
  clipToEmbedUrl,
  instagramPermalink,
  MAX_CLIPS,
  type Comedian,
} from "@/data/comedians";
import { isDraftText } from "@/lib/draftText";
import { trackSiteClick } from "@/lib/trackSiteClick";
import styles from "@/app/page.module.css";

const socialLabels: Record<string, string> = {
  instagram: "Instagram",
  website: "Verkkosivu",
  tiktok: "TikTok",
  facebook: "Facebook",
  youtube: "YouTube",
};

/** Long enough to read a short intro; a full round of seven takes about a minute. */
const ROTATE_MS = 9_000;

export default function ComedianStage({ comedians }: { comedians: Comedian[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = comedians.length;
  const comedian = comedians[index] ?? comedians[0];
  const photo = comedian?.photo ?? null;

  useEffect(() => {
    const id = window.location.hash.replace("#", "");
    const found = comedians.findIndex((person) => person.id === id);
    if (found >= 0) setIndex(found);
  }, [comedians]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (paused || motion.matches) return;

    let timer = 0;
    const start = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(() => {
        setIndex((current) => (current + 1) % count);
      }, ROTATE_MS);
    };

    const onVisibility = () => {
      if (document.hidden) window.clearTimeout(timer);
      else start();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [paused, index, count]);

  if (!comedian || count === 0) return null;

  function show(next: number) {
    setIndex((next + count) % count);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      show(index + 1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      show(index - 1);
    }
  }

  const socialEntries = Object.entries(comedian.socials).filter(([, url]) => Boolean(url)) as [
    string,
    string,
  ][];
  const clips = comedian.clips
    .filter((url) => Boolean(url))
    .slice(0, MAX_CLIPS)
    .map((url) => ({ url, instagram: instagramPermalink(url) }));
  const instagramCount = clips.filter((clip) => clip.instagram).length;
  const videoCount = clips.length - instagramCount;
  const wideClips = clips.length > 2 || instagramCount > 0;
  const mixedClips = instagramCount > 0 && videoCount > 0;
  const stageClass =
    clips.length === 0
      ? `${styles.stage} ${styles.stageNoClips}`
      : wideClips
        ? `${styles.stage} ${styles.stageWideClips}`
        : styles.stage;
  const clipsClass = mixedClips
    ? `${styles.clips} ${styles.clipsWide} ${styles.clipsMixed}`
    : wideClips
      ? `${styles.clips} ${styles.clipsWide}`
      : clips.length === 1
        ? `${styles.clips} ${styles.clipsSingle}`
        : styles.clips;
  /** Desktop mixed layout: videos stack in column 1, each Instagram embed spans them. */
  const placements = clips.map(({ instagram }, slot): CSSProperties | undefined => {
    if (!mixedClips) return undefined;
    const before = clips.slice(0, slot);
    if (instagram) {
      const column = before.filter((clip) => clip.instagram).length + 2;
      return { "--clip-col": column, "--clip-row": `1 / span ${videoCount}` } as CSSProperties;
    }
    const row = before.filter((clip) => !clip.instagram).length + 1;
    return { "--clip-col": 1, "--clip-row": row } as CSSProperties;
  });

  return (
    <div
      className={styles.comedianDeck}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className={styles.comedianToolbar}>
        <button
          type="button"
          className={styles.comedianArrow}
          onClick={() => show(index - 1)}
          aria-label="Edellinen koomikko"
        >
          ←
        </button>
        <p className={styles.comedianCount}>
          {index + 1} / {count}
        </p>
        <button
          type="button"
          className={styles.comedianArrow}
          onClick={() => show(index + 1)}
          aria-label="Seuraava koomikko"
        >
          →
        </button>
        <ul className={styles.comedianPicker}>
          {comedians.map((person, personIndex) => {
            const active = personIndex === index;
            return (
              <li key={person.id}>
                <button
                  type="button"
                  className={active ? styles.comedianPickActive : styles.comedianPick}
                  aria-current={active ? "true" : undefined}
                  aria-label={person.name}
                  onClick={() => {
                    trackSiteClick({
                      kind: "comedian",
                      label: person.name,
                      href: `#${person.id}`,
                      meta: { comedian: person.name, comedianId: person.id },
                    });
                    show(personIndex);
                  }}
                >
                  {person.initials}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <article
        key={comedian.id}
        className={stageClass}
        id={comedian.id}
        aria-label={comedian.name}
      >
        <div className={styles.photoWrap}>
          {photo ? (
            <Image
              className={styles.photo}
              src={photo}
              alt={comedian.name}
              fill
              sizes="(max-width: 860px) 100vw, 32vw"
              unoptimized={photo.startsWith("http")}
            />
          ) : (
            <div className={styles.photoFallback} aria-hidden="true">
              {comedian.initials}
            </div>
          )}
        </div>
        {socialEntries.length > 0 ? (
          <ul className={styles.socials}>
            {socialEntries.map(([key, url]) => (
              <li key={key}>
                <TrackedLink
                  className={styles.socialLink}
                  href={url}
                  kind="social"
                  label={`${comedian.name} · ${socialLabels[key] ?? key}`}
                  meta={{
                    comedian: comedian.name,
                    comedianId: comedian.id,
                    platform: socialLabels[key] ?? key,
                  }}
                >
                  {socialLabels[key] ?? key}
                </TrackedLink>
              </li>
            ))}
          </ul>
        ) : null}
        <h3 className={styles.comedianName}>{comedian.name}</h3>
        {comedian.bio && !isDraftText(comedian.bio) ? (
          <p className={styles.comedianBio}>{comedian.bio}</p>
        ) : null}
        {clips.length > 0 ? (
          <ul
            className={clipsClass}
            style={
              mixedClips ? ({ "--instagram-count": instagramCount } as CSSProperties) : undefined
            }
          >
            {clips.map(({ url, instagram }, slot) => {
              const embed = instagram ? null : clipToEmbedUrl(url);
              const label = `Klippi ${slot + 1}`;
              return (
                <li
                  key={`${comedian.id}-${slot}`}
                  className={
                    instagram ? `${styles.clipSlot} ${styles.clipSlotInstagram}` : styles.clipSlot
                  }
                  style={placements[slot]}
                >
                  {instagram ? (
                    <InstagramEmbed className={styles.instagramEmbed} permalink={instagram} />
                  ) : embed ? (
                    <TrackedClip
                      className={styles.clipFrame}
                      embedUrl={embed}
                      sourceUrl={url}
                      title={`${comedian.name}, ${label}`}
                      comedianName={comedian.name}
                      comedianId={comedian.id}
                      clipLabel={label}
                    />
                  ) : (
                    <TrackedLink
                      className={styles.clipLink}
                      href={url}
                      kind="clip"
                      label={`${comedian.name} · ${label}`}
                      meta={{
                        comedian: comedian.name,
                        comedianId: comedian.id,
                        clip: label,
                        platform: "Video",
                      }}
                    >
                      Katso video
                    </TrackedLink>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
      </article>
    </div>
  );
}
