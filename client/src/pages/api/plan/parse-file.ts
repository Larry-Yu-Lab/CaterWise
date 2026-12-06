import type { NextApiRequest, NextApiResponse } from "next";

import {
  type ParsedFileResult,
  parseEventFile,
  parseEventText,
} from "@/lib/engine/file-parser";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "6mb",
    },
  },
};

type ParseRequest = {
  filename?: string;
  contentBase64?: string;
  text?: string;
  url?: string;
};

type Fail = { ok: false; error: string };

function buildGoogleExportUrl(rawUrl: string): {
  exportUrl: string;
  filename: string;
} | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.hostname !== "docs.google.com") return null;

  const docMatch = parsed.pathname.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (docMatch) {
    return {
      exportUrl: `https://docs.google.com/document/d/${docMatch[1]}/export?format=txt`,
      filename: "google-doc.txt",
    };
  }

  const sheetMatch = parsed.pathname.match(
    /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
  );
  if (sheetMatch) {
    const gid =
      parsed.searchParams.get("gid") ?? parsed.hash.match(/gid=(\d+)/)?.[1];
    const gidParam = gid ? `&gid=${encodeURIComponent(gid)}` : "";
    return {
      exportUrl: `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=csv${gidParam}`,
      filename: "google-sheet.csv",
    };
  }

  return null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ParsedFileResult | Fail>,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as ParseRequest;

  if (typeof body.url === "string" && body.url.trim().length > 0) {
    const target = buildGoogleExportUrl(body.url);
    if (!target) {
      return res.status(400).json({
        ok: false,
        error:
          "Provide a valid docs.google.com/document/d/... or docs.google.com/spreadsheets/d/... link, or download and drop the file directly.",
      });
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const response = await fetch(target.exportUrl, {
        signal: ctrl.signal,
        redirect: "follow",
        headers: { "User-Agent": "CaterWise-MVP/1.0" },
      });

      const finalUrl = response.url || "";
      const contentType = response.headers.get("content-type") ?? "";
      if (
        !response.ok ||
        finalUrl.includes("accounts.google.com") ||
        contentType.includes("text/html")
      ) {
        return res.status(200).json({
          ok: false,
          error:
            "That Google Doc/Sheet is private. Set sharing to 'Anyone with the link can view' or File → Download as .docx / .xlsx / .pdf and drop it above.",
        });
      }

      const buf = Buffer.from(await response.arrayBuffer());
      const parsed = parseEventFile(target.filename, buf);
      return res.status(200).json(parsed);
    } catch {
      return res.status(200).json({
        ok: false,
        error:
          "Could not fetch that Google link right now. File → Download as .docx / .xlsx / .pdf and drop it above instead.",
      });
    } finally {
      clearTimeout(timer);
    }
  }

  if (typeof body.text === "string" && body.text.trim().length > 0) {
    return res.status(200).json(parseEventText(body.text));
  }

  const filename = (body.filename ?? "").trim();
  const contentBase64 = (body.contentBase64 ?? "").trim();

  if (!filename || !contentBase64) {
    return res.status(400).json({
      ok: false,
      error: "Provide a file (filename + contentBase64), text, or Google URL",
    });
  }

  try {
    const buffer = Buffer.from(contentBase64, "base64");
    const parsed = parseEventFile(filename, buffer);
    return res.status(200).json(parsed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse uploaded file";
    return res.status(200).json({ ok: false, error: message });
  }
}
