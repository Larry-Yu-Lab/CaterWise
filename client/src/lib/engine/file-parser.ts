import { inflateRawSync } from "node:zlib";

import type { EventConstraints } from "@/context/PlanningContext";
import { DEFAULT_DIETARY, type DietaryTag } from "@/data/mock-plan";

export type ParsedFileResult = {
  ok: true;
  extracted: Partial<EventConstraints>;
  extractedLabels: string[];
  summary: string;
  note?: string;
};

const DIET_PATTERNS: { key: string; label: string; regex: RegExp }[] = [
  {
    key: "gf",
    label: "Gluten-Free",
    regex: /\b(?:gluten[- ]?free|celiac|coeliac|gf)\b/i,
  },
  { key: "vegan", label: "Vegan", regex: /\bvegan\b/i },
  { key: "halal", label: "Halal", regex: /\bhalal\b/i },
  {
    key: "nut",
    label: "Nut-Free",
    regex: /\b(?:nut[- ]?free|peanut|tree ?nut)\b/i,
  },
  { key: "veg", label: "Vegetarian", regex: /\b(?:vegetarian|veggie)\b/i },
  {
    key: "df",
    label: "Dairy-Free",
    regex: /\b(?:dairy[- ]?free|lactose[- ]?free)\b/i,
  },
];

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return entries;

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < totalEntries && cdOffset + 46 <= buffer.length; i++) {
    if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const nameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

    const name = buffer
      .subarray(cdOffset + 46, cdOffset + 46 + nameLen)
      .toString("utf8");
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (
      localHeaderOffset + 30 > buffer.length ||
      buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      continue;
    }

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) continue;

    const slice = buffer.subarray(dataStart, dataEnd);
    try {
      if (method === 0) {
        entries.set(name, slice);
      } else if (method === 8) {
        entries.set(name, inflateRawSync(slice));
      }
    } catch {
      // Skip corrupted or unsupported entry
    }
  }

  return entries;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const delimiter =
    firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Za-z]/g, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

function parseXlsxRows(buffer: Buffer): string[][] {
  const entries = readZipEntries(buffer);
  const sharedStringsBuf = entries.get("xl/sharedStrings.xml");
  const sharedStrings: string[] = [];

  if (sharedStringsBuf) {
    const xml = sharedStringsBuf.toString("utf8");
    const siMatches = xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g);
    for (const m of siMatches) {
      const texts = [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(
        (t) => decodeXmlEntities(t[1]),
      );
      sharedStrings.push(texts.join(""));
    }
  }

  const sheetKey = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort()[0];
  if (!sheetKey) return [];

  const sheetXml = entries.get(sheetKey)?.toString("utf8") ?? "";
  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(
      /<c\b([^>]*)>([\s\S]*?)<\/c>/g,
    )) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2];
      const refMatch = attrs.match(/\br="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const idx = refMatch ? colRefToIndex(refMatch[1]) : cells.length;
      const cellType = typeMatch?.[1] ?? "";

      let value = "";
      if (cellType === "inlineStr") {
        const tMatches = [...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)];
        value = decodeXmlEntities(tMatches.map((t) => t[1]).join(""));
      } else {
        const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
        const raw = vMatch ? decodeXmlEntities(vMatch[1]) : "";
        if (cellType === "s") {
          value = sharedStrings[Number(raw)] ?? "";
        } else {
          value = raw;
        }
      }

      while (cells.length <= idx) cells.push("");
      cells[idx] = value.trim();
    }

    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }

  return rows;
}

function parseDocxText(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const docBuf = entries.get("word/document.xml");
  if (!docBuf) return "";
  const xml = docBuf.toString("utf8");
  return decodeXmlEntities(
    xml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/w:tr>/g, "\n")
      .replace(/<\/w:tc>/g, " | ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}

function parsePdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];
  for (const m of raw.matchAll(/\(([^()\\]{3,160})\)/g)) {
    const cleaned = m[1].replace(/[^\x20-\x7E]/g, " ").trim();
    if (cleaned.length >= 3 && /[a-zA-Z0-9]/.test(cleaned)) {
      chunks.push(cleaned);
    }
  }
  return chunks.join(" ");
}

function parseDateToIso(raw: string): string | undefined {
  const cleaned = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;

  const dmy = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return undefined;
}

function parseTimeTo24h(raw: string): string | undefined {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!m) return undefined;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const meridiem = m[3]?.toLowerCase();
  if (meridiem === "pm" && hours < 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return undefined;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function mergeDietaryFromCounts(counts: Map<string, number>): DietaryTag[] {
  const base = DEFAULT_DIETARY.map((d) => ({ ...d }));
  for (const [label, count] of counts.entries()) {
    if (count <= 0) continue;
    const existing = base.find(
      (d) => d.name.toLowerCase() === label.toLowerCase(),
    );
    if (existing) {
      existing.active = true;
      existing.count = count;
    } else {
      base.push({
        id: `parsed-${label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
        name: label,
        count,
        active: true,
      });
    }
  }
  return base;
}

function extractFromRows(rows: string[][]): {
  extracted: Partial<EventConstraints>;
  labels: string[];
  summary: string;
} {
  if (rows.length === 0) {
    return { extracted: {}, labels: [], summary: "" };
  }

  const firstRow = rows[0].map((c) => c.toLowerCase());
  const looksLikeHeader = firstRow.some((c) =>
    /name|guest|attendee|email|diet|allerg|food|requirement|meal/i.test(c),
  );
  const dataRows = looksLikeHeader ? rows.slice(1) : rows;

  const extracted: Partial<EventConstraints> = {};
  const labels: string[] = [];
  const dietCounts = new Map<string, number>();

  // First check if this is a key-value summary table rather than a guest roster
  const joinedText = rows.map((r) => r.join(" ")).join("\n");
  const kvResult = extractFromText(joinedText);

  const isGuestList =
    looksLikeHeader ||
    (dataRows.length >= 5 &&
      rows.every((r) => r.length >= 1) &&
      !kvResult.extracted.guestCount);

  if (isGuestList && dataRows.length > 0) {
    extracted.guestCount = dataRows.length;
    labels.push(`${dataRows.length} guests`);

    const dietColIdx = firstRow.findIndex((c) =>
      /diet|allerg|food|requirement|meal|note/i.test(c),
    );

    for (const row of dataRows) {
      const cellText =
        dietColIdx >= 0 ? (row[dietColIdx] ?? "") : row.join(" ");
      if (!cellText || /^(none|n\/a|nil|standard|-)$/i.test(cellText.trim())) {
        continue;
      }
      for (const pattern of DIET_PATTERNS) {
        if (pattern.regex.test(cellText)) {
          dietCounts.set(
            pattern.label,
            (dietCounts.get(pattern.label) ?? 0) + 1,
          );
        }
      }
    }
  } else {
    Object.assign(extracted, kvResult.extracted);
    labels.push(...kvResult.labels);
  }

  if (dietCounts.size > 0) {
    extracted.dietary = mergeDietaryFromCounts(dietCounts);
    for (const [label, count] of dietCounts.entries()) {
      labels.push(`${count} ${label}`);
    }
  }

  return {
    extracted,
    labels,
    summary: joinedText.slice(0, 600),
  };
}

function extractFromText(text: string): {
  extracted: Partial<EventConstraints>;
  labels: string[];
  summary: string;
} {
  const extracted: Partial<EventConstraints> = {};
  const labels: string[] = [];

  const guestMatch =
    text.match(
      /(?:guests?|headcount|attendees?|people)\s*[:=-]?\s*(\d{1,4})/i,
    ) ?? text.match(/(\d{1,4})\s*(?:guests?|attendees?|people|pax)\b/i);
  if (guestMatch) {
    const n = Number(guestMatch[1]);
    if (n > 0 && n <= 5000) {
      extracted.guestCount = n;
      labels.push(`${n} guests`);
    }
  }

  const budgetMatch =
    text.match(
      /(?:budget|ceiling|max(?:imum)?\s*spend)\s*[:=-]?\s*\$?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    ) ?? text.match(/\$\s*([0-9][0-9,]{1,6})(?:\.\d{2})?/);
  if (budgetMatch) {
    const b = Math.round(Number(budgetMatch[1].replace(/,/g, "")));
    if (b > 0) {
      extracted.budget = b;
      labels.push(`$${b.toLocaleString()} budget`);
    }
  }

  const venueMatch = text.match(
    /(?:venue|location|address|where)\s*[:=-]\s*([^\n|;]{3,120})/i,
  );
  if (venueMatch) {
    const loc = venueMatch[1].trim();
    extracted.location = loc;
    labels.push(`Venue: ${loc}`);
  }

  const dateMatch =
    text.match(/(?:date|when)\s*[:=-]\s*([^\n|;]{4,40})/i) ??
    text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/);
  if (dateMatch) {
    const iso = parseDateToIso(dateMatch[1]);
    if (iso) {
      extracted.eventDate = iso;
      labels.push(`Date: ${iso}`);
    }
  }

  const timeMatch =
    text.match(
      /(?:time|serving|delivery)\s*[:=-]\s*(\d{1,2}:\d{2}\s*(?:am|pm)?)/i,
    ) ?? text.match(/\b(\d{1,2}:\d{2}\s*(?:am|pm))\b/i);
  if (timeMatch) {
    const t = parseTimeTo24h(timeMatch[1]);
    if (t) {
      extracted.eventTime = t;
      labels.push(`Time: ${t}`);
    }
  }

  const dietCounts = new Map<string, number>();
  for (const pattern of DIET_PATTERNS) {
    const beforeMatch = text.match(
      new RegExp(`(\\d{1,3})\\s*x?\\s*${pattern.regex.source}`, "i"),
    );
    const afterMatch = text.match(
      new RegExp(`${pattern.regex.source}\\s*[:=-]?\\s*(\\d{1,3})`, "i"),
    );
    const count = Number(beforeMatch?.[1] ?? afterMatch?.[1] ?? 0);
    if (count > 0) {
      dietCounts.set(pattern.label, count);
    }
  }

  if (dietCounts.size > 0) {
    extracted.dietary = mergeDietaryFromCounts(dietCounts);
    for (const [label, count] of dietCounts.entries()) {
      labels.push(`${count} ${label}`);
    }
  }

  return {
    extracted,
    labels,
    summary: text.slice(0, 600),
  };
}

export function parseEventFile(
  filename: string,
  buffer: Buffer,
): ParsedFileResult {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
    const rows = parseCsvRows(buffer.toString("utf8"));
    const result = extractFromRows(rows);
    return {
      ok: true,
      extracted: result.extracted,
      extractedLabels: result.labels,
      summary: result.summary,
      note:
        result.labels.length === 0
          ? "No structured fields recognized in spreadsheet — filename attached for AI context."
          : undefined,
    };
  }

  if (lower.endsWith(".xlsx")) {
    const rows = parseXlsxRows(buffer);
    const result = extractFromRows(rows);
    return {
      ok: true,
      extracted: result.extracted,
      extractedLabels: result.labels,
      summary: result.summary,
      note:
        rows.length === 0
          ? "Could not read cells from .xlsx — attached filename for AI context."
          : result.labels.length === 0
            ? "Spreadsheet read, no matching constraint fields found."
            : undefined,
    };
  }

  if (lower.endsWith(".docx")) {
    const text = parseDocxText(buffer);
    const result = extractFromText(text);
    return {
      ok: true,
      extracted: result.extracted,
      extractedLabels: result.labels,
      summary: result.summary,
      note: !text
        ? "Could not read text from .docx — attached filename for AI context."
        : result.labels.length === 0
          ? "Document read, no explicit guest/budget fields found."
          : undefined,
    };
  }

  if (lower.endsWith(".pdf")) {
    const text = parsePdfText(buffer);
    const result = text
      ? extractFromText(text)
      : { extracted: {}, labels: [], summary: "" };
    return {
      ok: true,
      extracted: result.extracted,
      extractedLabels: result.labels,
      summary: result.summary,
      note:
        result.labels.length === 0
          ? "PDF attached. Compressed or scanned PDFs cannot be auto-parsed — please verify constraints manually."
          : undefined,
    };
  }

  if (lower.endsWith(".txt") || lower.endsWith(".json")) {
    const text = buffer.toString("utf8");
    const result = extractFromText(text);
    return {
      ok: true,
      extracted: result.extracted,
      extractedLabels: result.labels,
      summary: result.summary,
    };
  }

  return {
    ok: true,
    extracted: {},
    extractedLabels: [],
    summary: "",
    note: `Attached ${filename}. Legacy binary formats (.xls / .doc) are attached by filename; use .csv, .xlsx, or .docx for auto-fill.`,
  };
}
