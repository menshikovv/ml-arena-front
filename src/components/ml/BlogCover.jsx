import { useState } from "react";
import { Code2 } from "lucide-react";
import { API_URL } from "@/api/client";

function absoluteMediaUrl(value) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `${API_URL}${value.startsWith("/") ? value : `/${value}`}`;
}

export function blogCoverVisual(post) {
  const cover = post?.cover;
  const imageUrl = absoluteMediaUrl(cover?.url)
    || (cover?.id ? `${API_URL}/api/v1/blog/media/${cover.id}` : null);
  return imageUrl
    ? { imageUrl, alt: cover?.alt || post?.title || "Обложка материала ML-Арены" }
    : { type: "grid" };
}

export default function BlogCover({ visual, compact = false, className = "" }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (visual?.imageUrl && failedUrl !== visual.imageUrl) {
    return (
      <div className={`relative overflow-hidden bg-secondary ${className}`}>
        <img
          src={visual.imageUrl}
          alt={compact ? "" : visual.alt || ""}
          loading={compact ? "lazy" : "eager"}
          decoding="async"
          onError={() => setFailedUrl(visual.imageUrl)}
          className={compact ? "h-full w-full object-cover" : "relative z-[1] h-full w-full object-contain"}
        />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={`relative grid place-items-center overflow-hidden bg-secondary/60 text-primary ${className}`}>
      <div className="absolute inset-0 bg-grid-pattern opacity-50" />
      <span className="relative grid h-12 w-12 place-items-center rounded-md border border-primary/20 bg-primary/10"><Code2 size={24} /></span>
    </div>
  );
}
