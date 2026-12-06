import type { NextApiRequest, NextApiResponse } from "next";

import {
  type ParsedFileResult,
  parseEventFile,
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
};

type Fail = { ok: false; error: string };

export default function handler(
  req: NextApiRequest,
  res: NextApiResponse<ParsedFileResult | Fail>,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as ParseRequest;
  const filename = (body.filename ?? "").trim();
  const contentBase64 = (body.contentBase64 ?? "").trim();

  if (!filename || !contentBase64) {
    return res
      .status(400)
      .json({ ok: false, error: "filename and contentBase64 are required" });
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
