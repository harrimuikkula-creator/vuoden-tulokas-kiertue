"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

const SCRIPT_SRC = "https://www.instagram.com/embed.js";

let scriptLoader: Promise<void> | null = null;

function loadEmbedScript() {
  if (window.instgrm) return Promise.resolve();
  if (scriptLoader) return scriptLoader;
  scriptLoader = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoader = null;
      resolve();
    };
    document.body.appendChild(script);
  });
  return scriptLoader;
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Instagram's official blockquote embed; embed.js swaps it for the post iframe. */
export default function InstagramEmbed({
  className,
  permalink,
}: {
  className?: string;
  permalink: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const href = escapeAttr(`${permalink}?utm_source=ig_embed&utm_campaign=loading`);
  // embed.js replaces the blockquote in place, so React must not own these children.
  const markup = `<blockquote class="instagram-media" data-instgrm-permalink="${href}" data-instgrm-version="14"><a href="${href}" target="_blank" rel="noopener noreferrer">Katso Instagramissa</a></blockquote>`;

  useEffect(() => {
    let cancelled = false;
    loadEmbedScript().then(() => {
      if (!cancelled && ref.current) window.instgrm?.Embeds.process();
    });
    return () => {
      cancelled = true;
    };
  }, [permalink]);

  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: markup }} />;
}
