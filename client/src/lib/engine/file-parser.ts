import { inflateRawSync, inflateSync } from "node:zlib";

import type { EventConstraints } from "@/context/PlanningContext";
import {
  AGE_OPTIONS,
  DEFAULT_DIETARY,
  type DietaryTag,
  DURATION_OPTIONS,
} from "@/data/mock-plan";
import { type FoodOptionId, formatFoodSelection } from "@/lib/engine/vendors";

export type ParsedFileResult = {
  ok: true;
  extracted: Partial<EventConstraints>;
  extractedLabels: string[];
  missingRequired: string[];
  summary: string;
  note?: string;
};

const DIET_PATTERNS: { key: string; label: string; regex: RegExp }[] = [
  {
    key: "gf",
    label: "Gluten-Free",
    regex: /\b(?:gluten[- ]?free|co?eliac|gf)\b/i,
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

const FOOD_PATTERNS: { id: Exclude<FoodOptionId, "any">; regex: RegExp }[] = [
  {
    id: "sandwiches",
    regex:
      /\b(?:sandwich|sandwiches|wrap|wraps|focaccia|baguette|bakery platters?)\b/i,
  },
  {
    id: "bowls",
    regex:
      /\b(?:salad bowls?|grain bowls?|salads?\s*&\s*bowls?|poke bowls?)\b/i,
  },
  {
    id: "asian",
    regex:
      /\b(?:asian|noodles?|fried rice|sushi|bento|dumplings?|gyoza|thai|vietnamese|banh\s*mi|indian|curry|curries)\b/i,
  },
  {
    id: "bbq",
    regex: /\b(?:bbq|barbecue|burgers?|sliders?|smoke\s*&\s*grill)\b/i,
  },
  { id: "pizza", regex: /\b(?:pizzas?|pizzerias?)\b/i },
  {
    id: "mexican",
    regex: /\b(?:mexican|tacos?|burritos?|quesadillas?|fajitas?)\b/i,
  },
  {
    id: "grazing",
    regex:
      /\b(?:grazing|mezze|pastr(?:y|ies)|morning\s*tea|afternoon\s*tea|cheese\s*platter|canap[eé]s?)\b/i,
  },
];

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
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

export function parseCsvRows(text: string): string[][] {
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

function excelSerialToIsoDate(serial: number): string | undefined {
  if (!Number.isFinite(serial) || serial < 40000 || serial > 65000) {
    return undefined;
  }
  const utcMs = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(utcMs);
  if (Number.isNaN(d.getTime())) return undefined;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function excelFractionToTime(fraction: number): string | undefined {
  if (!Number.isFinite(fraction) || fraction <= 0 || fraction >= 1) {
    return undefined;
  }
  const totalMinutes = Math.round(fraction * 24 * 60) % 1440;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function normalizeSpreadsheetRows(rows: string[][]): string[][] {
  return rows.map((row) =>
    row.map((cell, idx) => {
      const num = Number(cell);
      if (!cell || Number.isNaN(num)) return cell;
      const prevCell = idx > 0 ? row[idx - 1].toLowerCase() : "";
      if (
        /\bdate\b/.test(prevCell) &&
        num >= 40000 &&
        num <= 65000 &&
        Number.isInteger(num)
      ) {
        return excelSerialToIsoDate(num) ?? cell;
      }
      if (
        /\btime\b|\bserving\b|\bdelivery\b/.test(prevCell) &&
        num > 0 &&
        num < 1
      ) {
        return excelFractionToTime(num) ?? cell;
      }
      return cell;
    }),
  );
}

function parseXlsxSheets(buffer: Buffer): string[][][] {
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

  const sheetKeys = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)/i)?.[1] ?? 0);
      const nb = Number(b.match(/sheet(\d+)/i)?.[1] ?? 0);
      return na - nb;
    });

  const sheets: string[][][] = [];

  for (const sheetKey of sheetKeys) {
    const sheetXml = entries.get(sheetKey)?.toString("utf8") ?? "";
    const rows: string[][] = [];

    for (const rowMatch of sheetXml.matchAll(
      /<row\b[^>]*>([\s\S]*?)<\/row>/g,
    )) {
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
          const tMatches = [
            ...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),
          ];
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

    if (rows.length > 0) {
      sheets.push(normalizeSpreadsheetRows(rows));
    }
  }

  return sheets;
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

function parseOdtText(buffer: Buffer): string {
  const entries = readZipEntries(buffer);
  const contentBuf = entries.get("content.xml");
  if (!contentBuf) return "";
  const xml = contentBuf.toString("utf8");
  return decodeXmlEntities(
    xml
      .replace(/<\/text:p>/g, "\n")
      .replace(/<\/text:h>/g, "\n")
      .replace(/<\/table:table-row>/g, "\n")
      .replace(/<\/table:table-cell>/g, " | ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}

function parseRtfText(buffer: Buffer): string {
  const raw = buffer.toString("utf8");
  return raw
    .replace(/\{\\fonttbl[\s\S]*?\}/g, " ")
    .replace(/\{\\colortbl[\s\S]*?\}/g, " ")
    .replace(/\{\\stylesheet[\s\S]*?\}/g, " ")
    .replace(/\\par\b/g, "\n")
    .replace(/\\line\b/g, "\n")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    )
    .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
    .replace(/[{}]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function parseHtmlText(buffer: Buffer): string {
  const raw = buffer.toString("utf8");
  return decodeXmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
      .replace(/<\/(?:td|th)>/gi, " | ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}

function unescapePdfLiteral(str: string): string {
  return str
    .replace(/\\([0-7]{1,3})/g, (_, oct) =>
      String.fromCharCode(parseInt(oct, 8)),
    )
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextFromPdfStream(streamText: string): string[] {
  const lines: string[] = [];
  let currentLine: string[] = [];

  const flushLine = () => {
    const joined = currentLine.join("").replace(/\s+/g, " ").trim();
    if (joined.length > 0) lines.push(joined);
    currentLine = [];
  };

  const tokenRegex =
    /\[((?:[^[\]]|\((?:\\.|[^\\()])*\))*)\]\s*TJ|\(((?:\\.|[^\\()])*)\)\s*Tj|(?:T\*|\b(?:TD|Td)\b)/g;

  let hasOperatorMatch = false;
  for (const m of streamText.matchAll(tokenRegex)) {
    hasOperatorMatch = true;
    if (m[1] !== undefined) {
      for (const part of m[1].matchAll(/\(((?:\\.|[^\\()])*)\)/g)) {
        currentLine.push(unescapePdfLiteral(part[1]));
      }
    } else if (m[2] !== undefined) {
      currentLine.push(unescapePdfLiteral(m[2]));
    } else {
      flushLine();
    }
  }
  flushLine();

  if (hasOperatorMatch && lines.length > 0) {
    return lines;
  }

  const fallback: string[] = [];
  for (const m of streamText.matchAll(/\(((?:\\.|[^\\()]){2,200})\)/g)) {
    const cleaned = unescapePdfLiteral(m[1])
      .replace(/[^\x20-\x7E\n]/g, " ")
      .trim();
    if (cleaned.length >= 2 && /[a-zA-Z0-9]/.test(cleaned)) {
      fallback.push(cleaned);
    }
  }
  return fallback;
}

function parsePdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const segments: string[] = [];

  const streamMarker = Buffer.from("stream", "ascii");
  const endMarker = Buffer.from("endstream", "ascii");
  let pos = 0;

  while (pos < buffer.length) {
    const sIdx = buffer.indexOf(streamMarker, pos);
    if (sIdx === -1) break;

    let dataStart = sIdx + streamMarker.length;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) {
      dataStart += 2;
    } else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) {
      dataStart += 1;
    }

    const eIdx = buffer.indexOf(endMarker, dataStart);
    if (eIdx === -1) break;

    let dataEnd = eIdx;
    while (
      dataEnd > dataStart &&
      (buffer[dataEnd - 1] === 0x0a || buffer[dataEnd - 1] === 0x0d)
    ) {
      dataEnd--;
    }

    const slice = buffer.subarray(dataStart, dataEnd);
    let decodedText = "";
    try {
      decodedText = inflateSync(slice).toString("latin1");
    } catch {
      try {
        decodedText = inflateRawSync(slice).toString("latin1");
      } catch {
        decodedText = slice.toString("latin1");
      }
    }

    const extracted = extractTextFromPdfStream(decodedText);
    if (extracted.length > 0) {
      segments.push(extracted.join("\n"));
    }
    pos = eIdx + endMarker.length;
  }

  if (segments.length > 0) {
    return segments.join("\n");
  }

  return extractTextFromPdfStream(raw).join("\n");
}

function upcomingIsoForMonthDay(month: number, day: number): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let year = today.getFullYear();
  let candidate = new Date(year, month - 1, day);
  if (candidate < today) {
    year += 1;
    candidate = new Date(year, month - 1, day);
  }
  return `${candidate.getFullYear()}-${String(candidate.getMonth() + 1).padStart(2, "0")}-${String(candidate.getDate()).padStart(2, "0")}`;
}

function parseDateToIso(raw: string): string | undefined {
  const cleaned = raw.trim().replace(/,/g, " ").replace(/\s+/g, " ");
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

  const monthFirst = cleaned.match(
    /^([a-zA-Z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/i,
  );
  if (monthFirst) {
    const month = MONTHS[monthFirst[1].toLowerCase()];
    const day = Number(monthFirst[2]);
    if (month && day >= 1 && day <= 31) {
      if (monthFirst[3]) {
        return `${monthFirst[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
      return upcomingIsoForMonthDay(month, day);
    }
  }

  const dayFirst = cleaned.match(
    /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)(?:\s+(\d{4}))?$/i,
  );
  if (dayFirst) {
    const day = Number(dayFirst[1]);
    const month = MONTHS[dayFirst[2].toLowerCase()];
    if (month && day >= 1 && day <= 31) {
      if (dayFirst[3]) {
        return `${dayFirst[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
      return upcomingIsoForMonthDay(month, day);
    }
  }

  return undefined;
}

function parseTimeTo24h(raw: string): string | undefined {
  const m = raw.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i);
  if (!m) return undefined;
  let hours = Number(m[1]);
  const minutes = Number(m[2] ?? "0");
  const meridiem = m[3]?.toLowerCase();
  if (!meridiem && m[2] === undefined) return undefined;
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

function formatResultLabels(extracted: Partial<EventConstraints>): string[] {
  const labels: string[] = [];
  const foodLabel = formatFoodSelection(
    extracted.foodTypes,
    extracted.foodNotes,
  );
  if (foodLabel) labels.push(`Food: ${foodLabel}`);
  if (extracted.guestCount) labels.push(`${extracted.guestCount} guests`);
  if (extracted.budget) {
    labels.push(`$${extracted.budget.toLocaleString()} budget`);
  }
  if (extracted.location) labels.push(`Venue: ${extracted.location}`);
  if (extracted.eventDate) labels.push(`Date: ${extracted.eventDate}`);
  if (extracted.eventTime) labels.push(`Time: ${extracted.eventTime}`);
  if (extracted.dietary) {
    for (const d of extracted.dietary) {
      if (d.active && d.count > 0) labels.push(`${d.count} ${d.name}`);
    }
  }
  if (extracted.ageFactor !== undefined) {
    const match = AGE_OPTIONS.find((a) => a.value === extracted.ageFactor);
    if (match) labels.push(match.label);
  }
  if (extracted.durationFactor !== undefined) {
    const match = DURATION_OPTIONS.find(
      (d) => d.value === extracted.durationFactor,
    );
    if (match) labels.push(match.label);
  }
  if (extracted.genderMalePct !== undefined) {
    labels.push(
      `${extracted.genderMalePct}% M / ${100 - extracted.genderMalePct}% F`,
    );
  }
  return labels;
}

function computeMissingRequired(
  extracted: Partial<EventConstraints>,
): string[] {
  const missing: string[] = [];
  if (!extracted.guestCount || extracted.guestCount < 1) {
    missing.push("Guest Count");
  }
  if (!extracted.budget || extracted.budget <= 0) {
    missing.push("Budget Ceiling");
  }
  if (!extracted.location?.trim()) {
    missing.push("Venue Address");
  }
  if (!extracted.eventDate) {
    missing.push("Event Date");
  }
  if (!extracted.eventTime) {
    missing.push("Serving Time");
  }
  return missing;
}

function extractFromText(text: string): {
  extracted: Partial<EventConstraints>;
  summary: string;
} {
  const extracted: Partial<EventConstraints> = {};

  const guestMatch =
    text.match(
      /(?:guests?|headcount|attendees?|participants?|people|pax)\s*[:=-]\s*(\d{1,4})\b/i,
    ) ??
    text.match(
      /\b(\d{1,4})\s+(?:[a-z]+\s+)?(?:guests?|attendees?|participants?|students?|hackers?|members?|delegates?|staff|people|pax)\b/i,
    );
  if (guestMatch) {
    const n = Number(guestMatch[1]);
    if (n > 0 && n <= 5000) {
      extracted.guestCount = n;
    }
  }

  const perHeadMatch = text.match(
    /\$\s*([0-9]+(?:\.\d{1,2})?)\s*(?:\/|per)\s*(?:person|guest|head|pp)\b/i,
  );
  const kMatch = text.match(
    /(?:budget|ceiling|max(?:imum)?\s*spend|spend)\s*[:=-]?\s*(?:AUD\s*)?\$?\s*([0-9]+(?:\.[0-9]+)?)\s*k\b/i,
  );
  const directBudgetMatch =
    text.match(
      /(?:budget|ceiling|max(?:imum)?\s*spend)\s*[:=-]?\s*(?:AUD\s*)?\$?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    ) ?? text.match(/(?:AUD\s*)?\$\s*([0-9][0-9,]{1,6})(?:\.\d{2})?/);

  if (perHeadMatch && extracted.guestCount) {
    const perHead = Number(perHeadMatch[1]);
    if (perHead > 0) {
      extracted.budget = Math.round(perHead * extracted.guestCount);
    }
  } else if (kMatch) {
    const b = Math.round(Number(kMatch[1]) * 1000);
    if (b > 0) extracted.budget = b;
  } else if (directBudgetMatch) {
    const b = Math.round(Number(directBudgetMatch[1].replace(/,/g, "")));
    if (b > 0) extracted.budget = b;
  }

  const venueMatch =
    text.match(
      /(?:venue|location|address|where|deliver to)\s*[:=-]\s*([^\n|;]{3,140}?)(?=(?:,\s*|\.\s+)(?:Budget|Date|Time|Serving|Guests?|Dietary|\d)|[\n|;]|$)/i,
    ) ?? text.match(/\bheld\s+at\s+([^\n|;.]{3,120})/i);
  if (venueMatch) {
    extracted.location = venueMatch[1].trim().replace(/[.,;]+$/, "");
  }

  const dateMatch =
    text.match(
      /(?:date|when)\s*[:=-]\s*([^\n|;]{4,40}?)(?=(?:,\s*|\.\s+)(?:Budget|Date|Time|Serving|Venue|Location|Guests?|Dietary)|[\n|;]|$)/i,
    ) ??
    text.match(
      /\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*(?:,?\s+\d{4})?)\b/i,
    );
  if (dateMatch) {
    const iso = parseDateToIso(dateMatch[1]);
    if (iso) extracted.eventDate = iso;
  }

  const timeMatch =
    text.match(
      /(?:serving\s*time|delivery\s*time|time|serving|delivery)\s*[:=-]\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/i,
    ) ?? text.match(/\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm))\b/i);
  if (timeMatch) {
    const t = parseTimeTo24h(timeMatch[1]);
    if (t) extracted.eventTime = t;
  }

  const dietCounts = new Map<string, number>();
  for (const pattern of DIET_PATTERNS) {
    const beforeMatch = text.match(
      new RegExp(`(\\d{1,3})\\s*x?\\s*${pattern.regex.source}`, "i"),
    );
    const afterMatch = text.match(
      new RegExp(`${pattern.regex.source}\\s*[:=(-]?\\s*(\\d{1,3})`, "i"),
    );
    const count = Number(beforeMatch?.[1] ?? afterMatch?.[1] ?? 0);
    if (count > 0) {
      dietCounts.set(pattern.label, count);
    }
  }
  if (dietCounts.size > 0) {
    extracted.dietary = mergeDietaryFromCounts(dietCounts);
  }

  const matchedFoods = FOOD_PATTERNS.filter((p) => p.regex.test(text)).map(
    (p) => p.id,
  );
  if (matchedFoods.length > 0) {
    extracted.foodTypes = Array.from(new Set(matchedFoods));
  }

  const foodLineMatch = text.match(
    /(?:food(?:\s*(?:type|option|preference|style))?|cuisine|menu|catering)\s*[:=-]\s*([^\n|;]{3,120})/i,
  );
  if (foodLineMatch) {
    const rawFood = foodLineMatch[1].trim().replace(/[.,;]+$/, "");
    if (rawFood) {
      extracted.foodNotes = rawFood;
    }
  }

  const lower = text.toLowerCase();
  if (
    /\b(?:university|student|students|teen|teens|campus|club|society|hackathon)\b/.test(
      lower,
    )
  ) {
    extracted.ageFactor = 1.15;
  } else if (/\b(?:executive|boardroom|vip|leadership)\b/.test(lower)) {
    extracted.ageFactor = 1.05;
  } else if (/\b(?:family|community|kids|children)\b/.test(lower)) {
    extracted.ageFactor = 0.9;
  } else if (
    /\b(?:corporate|office|staff|working professionals?)\b/.test(lower)
  ) {
    extracted.ageFactor = 1.0;
  }

  if (/\b(?:weekend|multi[- ]?day|2[- ]day|3[- ]day|summit)\b/.test(lower)) {
    extracted.durationFactor = 1.2;
  } else if (
    /\b(?:hackathon|all[- ]?day|full[- ]?day|10[- ]?hour)\b/.test(lower)
  ) {
    extracted.durationFactor = 1.1;
  } else if (
    /\b(?:briefing|90[- ]?min|1[- ]?hour|short lunch|lunch)\b/.test(lower)
  ) {
    extracted.durationFactor = 0.95;
  } else if (/\b(?:workshop|half[- ]?day|4[- ]?hour)\b/.test(lower)) {
    extracted.durationFactor = 1.0;
  }

  const maleMatch =
    text.match(/(\d{1,3})\s*%\s*(?:male|men|m)\b/i) ??
    text.match(/\b(\d{1,3})\s*\/\s*\d{1,3}\s*m\s*\/\s*f\b/i);
  if (maleMatch) {
    const pct = Number(maleMatch[1]);
    if (pct >= 0 && pct <= 100) extracted.genderMalePct = pct;
  }

  return {
    extracted,
    summary: text.slice(0, 700),
  };
}

function extractFromRows(rows: string[][]): {
  extracted: Partial<EventConstraints>;
  summary: string;
} {
  if (rows.length === 0) {
    return { extracted: {}, summary: "" };
  }

  const firstRow = rows[0].map((c) => c.toLowerCase());
  const looksLikeHeader = firstRow.some((c) =>
    /name|guest|attendee|email|diet|allerg|food|requirement|meal|rsvp|status|attending/i.test(
      c,
    ),
  );
  const rawDataRows = looksLikeHeader ? rows.slice(1) : rows;

  const statusColIdx = firstRow.findIndex((c) =>
    /status|rsvp|attending|confirmed/i.test(c),
  );
  const dietColIdx = firstRow.findIndex((c) =>
    /diet|allerg|food|requirement|meal|note/i.test(c),
  );

  const activeGuestRows = rawDataRows.filter((row) => {
    const firstCell = (row[0] ?? "").trim();
    if (/^(?:total|summary|subtotal|count)\b/i.test(firstCell)) return false;
    if (statusColIdx >= 0) {
      const status = (row[statusColIdx] ?? "").trim().toLowerCase();
      if (/^(?:no|declined?|cancelled?|not attending|n)$/i.test(status)) {
        return false;
      }
    }
    return row.some((cell) => cell.trim().length > 0);
  });

  const joinedText = rows.map((r) => r.join(": ")).join("\n");
  const textResult = extractFromText(joinedText);
  const extracted: Partial<EventConstraints> = { ...textResult.extracted };

  const dietCounts = new Map<string, number>();

  const isGuestRoster =
    looksLikeHeader ||
    (activeGuestRows.length >= 5 &&
      rows.every((r) => r.length >= 1) &&
      !textResult.extracted.guestCount);

  if (isGuestRoster && activeGuestRows.length > 0) {
    extracted.guestCount = activeGuestRows.length;

    for (const row of activeGuestRows) {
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
  }

  if (dietCounts.size > 0) {
    extracted.dietary = mergeDietaryFromCounts(dietCounts);
  }

  return {
    extracted,
    summary: joinedText.slice(0, 700),
  };
}

function mergeExtractions(
  parts: { extracted: Partial<EventConstraints>; summary: string }[],
): { extracted: Partial<EventConstraints>; summary: string } {
  const merged: Partial<EventConstraints> = {};
  const summaries: string[] = [];

  for (const part of parts) {
    if (part.summary) summaries.push(part.summary);
    const e = part.extracted;
    if (e.foodTypes && e.foodTypes.length > 0) {
      merged.foodTypes = Array.from(
        new Set([...(merged.foodTypes ?? []), ...e.foodTypes]),
      );
    }
    if (e.foodNotes && !merged.foodNotes) merged.foodNotes = e.foodNotes;
    if (e.guestCount && !merged.guestCount) merged.guestCount = e.guestCount;
    if (e.budget && !merged.budget) merged.budget = e.budget;
    if (e.location && !merged.location) merged.location = e.location;
    if (e.eventDate && !merged.eventDate) merged.eventDate = e.eventDate;
    if (e.eventTime && !merged.eventTime) merged.eventTime = e.eventTime;
    if (e.dietary && e.dietary.some((d) => d.active && d.count > 0)) {
      merged.dietary = e.dietary;
    }
    if (e.ageFactor !== undefined && merged.ageFactor === undefined) {
      merged.ageFactor = e.ageFactor;
    }
    if (e.durationFactor !== undefined && merged.durationFactor === undefined) {
      merged.durationFactor = e.durationFactor;
    }
    if (e.genderMalePct !== undefined && merged.genderMalePct === undefined) {
      merged.genderMalePct = e.genderMalePct;
    }
  }

  return {
    extracted: merged,
    summary: summaries.join("\n").slice(0, 900),
  };
}

export function parseEventText(text: string): ParsedFileResult {
  const trimmed = text.trim();
  const res = extractFromText(trimmed);
  const extractedLabels = formatResultLabels(res.extracted);
  const missingRequired = computeMissingRequired(res.extracted);
  return {
    ok: true,
    extracted: res.extracted,
    extractedLabels,
    missingRequired,
    summary: res.summary,
    note:
      extractedLabels.length === 0
        ? "No structured event constraints matched in the text. Try lines like 'Food: sandwiches', 'Guests: 75', 'Budget: $1200', 'Venue: ...'."
        : undefined,
  };
}

export function parseEventFile(
  filename: string,
  buffer: Buffer,
): ParsedFileResult {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".csv") || lower.endsWith(".tsv")) {
    const rows = normalizeSpreadsheetRows(
      parseCsvRows(buffer.toString("utf8")),
    );
    const res = extractFromRows(rows);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
      note:
        extractedLabels.length === 0
          ? "No structured fields recognized in spreadsheet. Filename attached for context."
          : undefined,
    };
  }

  if (lower.endsWith(".xlsx")) {
    const sheets = parseXlsxSheets(buffer);
    const merged = mergeExtractions(
      sheets.map((rows) => extractFromRows(rows)),
    );
    const extractedLabels = formatResultLabels(merged.extracted);
    return {
      ok: true,
      extracted: merged.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(merged.extracted),
      summary: merged.summary,
      note:
        sheets.length === 0
          ? "Could not read cells from .xlsx. Filename attached for context."
          : extractedLabels.length === 0
            ? "Spreadsheet read, no matching constraint fields found."
            : undefined,
    };
  }

  if (lower.endsWith(".docx")) {
    const text = parseDocxText(buffer);
    const res = extractFromText(text);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
      note: !text
        ? "Could not read text from .docx. Filename attached for context."
        : extractedLabels.length === 0
          ? "Document read, no explicit guest or budget fields found."
          : undefined,
    };
  }

  if (lower.endsWith(".odt")) {
    const text = parseOdtText(buffer);
    const res = extractFromText(text);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
      note: !text
        ? "Could not read text from .odt. Filename attached for context."
        : extractedLabels.length === 0
          ? "Document read, no explicit guest or budget fields found."
          : undefined,
    };
  }

  if (lower.endsWith(".rtf")) {
    const text = parseRtfText(buffer);
    const res = extractFromText(text);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
    };
  }

  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    const text = parseHtmlText(buffer);
    const res = extractFromText(text);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
    };
  }

  if (lower.endsWith(".pdf")) {
    const text = parsePdfText(buffer);
    const res = text ? extractFromText(text) : { extracted: {}, summary: "" };
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
      note:
        extractedLabels.length === 0
          ? "PDF attached. Scanned image-only PDFs cannot be auto-parsed. Verify details manually or paste the text."
          : undefined,
    };
  }

  if (lower.endsWith(".txt") || lower.endsWith(".json")) {
    const text = buffer.toString("utf8");
    const res = extractFromText(text);
    const extractedLabels = formatResultLabels(res.extracted);
    return {
      ok: true,
      extracted: res.extracted,
      extractedLabels,
      missingRequired: computeMissingRequired(res.extracted),
      summary: res.summary,
    };
  }

  return {
    ok: true,
    extracted: {},
    extractedLabels: [],
    missingRequired: computeMissingRequired({}),
    summary: "",
    note: `Attached ${filename}. Legacy binary formats (.xls / .doc) are attached by filename; export as .xlsx, .docx, .csv, or .pdf for automatic constraint extraction.`,
  };
}
