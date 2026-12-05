import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Match http(s) URLs, including ones wrapped like <https://...>. */
const URL_PATTERN = /(?:<(https?:\/\/[^>\s]+)>|(https?:\/\/[^\s<>\]\)]+))/g;

function trimTrailingPunctuation(url: string): {
  href: string;
  trailing: string;
} {
  const match = url.match(/^(.*?)([).,;:!?\]]+)$/);
  if (!match) return { href: url, trailing: "" };
  // Keep trailing chars that are part of the URL (rare); strip common punctuation.
  return { href: match[1], trailing: match[2] };
}

export function AiReplyText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of text.matchAll(URL_PATTERN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(text.slice(lastIndex, index));
    }

    const raw = match[1] ?? match[2] ?? "";
    const { href, trailing } = trimTrailingPunctuation(raw);
    nodes.push(
      <a
        key={`link-${key++}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-forest-emerald font-label break-all underline underline-offset-2"
      >
        {href}
      </a>,
    );
    if (trailing) nodes.push(trailing);

    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return (
    <div
      className={cn(
        "font-body text-body-md text-slate-ink text-pretty whitespace-pre-wrap",
        className,
      )}
    >
      {nodes}
    </div>
  );
}
