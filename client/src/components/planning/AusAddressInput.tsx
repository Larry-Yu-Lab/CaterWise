import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  MapPin,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Coords = { lat: number; lon: number };

type Suggestion = {
  id: string;
  label: string;
  lat: number;
  lon: number;
};

type AusAddressInputProps = {
  value: string;
  onChange: (value: string) => void;
  valid: boolean;
  coords?: Coords | null;
  onCoordsChange?: (coords: Coords | null) => void;
};

async function searchAustralianAddresses(query: string): Promise<Suggestion[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("countrycodes", "au");
  url.searchParams.set("limit", "6");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) return [];

  const data = (await res.json()) as {
    place_id: number;
    display_name: string;
    lat: string;
    lon: string;
  }[];
  return data
    .map((item) => ({
      id: String(item.place_id),
      label: item.display_name,
      lat: Number(item.lat),
      lon: Number(item.lon),
    }))
    .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon));
}

export function AusAddressInput({
  value,
  onChange,
  valid,
  coords,
  onCoordsChange,
}: AusAddressInputProps) {
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [locatingMap, setLocatingMap] = useState(false);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    // Don't re-query when the value was just chosen from a suggestion.
    if (verified && trimmed === value.trim()) {
      return;
    }

    const handle = window.setTimeout(() => {
      setLoading(true);
      searchAustralianAddresses(trimmed)
        .then((results) => {
          setSuggestions(results);
          setOpen(true);
        })
        .catch(() => setSuggestions([]))
        .finally(() => setLoading(false));
    }, 350);

    return () => window.clearTimeout(handle);
  }, [query, value, verified]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function selectSuggestion(suggestion: Suggestion) {
    setVerified(true);
    setQuery(suggestion.label);
    onChange(suggestion.label);
    onCoordsChange?.({ lat: suggestion.lat, lon: suggestion.lon });
    setSuggestions([]);
    setOpen(false);
    setShowMap(true);
  }

  async function toggleMapPreview() {
    if (showMap) {
      setShowMap(false);
      return;
    }
    if (!coords && query.trim().length >= 3) {
      setLocatingMap(true);
      try {
        const results = await searchAustralianAddresses(query.trim());
        if (results[0]) {
          onCoordsChange?.({ lat: results[0].lat, lon: results[0].lon });
        }
      } catch {
        // Fallback to Google Maps link inside preview card
      } finally {
        setLocatingMap(false);
      }
    }
    setShowMap(true);
  }

  const mapsExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query.trim() || "Perth WA",
  )}`;

  const osmEmbedUrl = coords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords.lon - 0.012},${coords.lat - 0.008},${coords.lon + 0.012},${coords.lat + 0.008}&layer=mapnik&marker=${coords.lat},${coords.lon}`
    : null;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-2">
      <div className="relative flex items-center">
        <MapPin
          className="text-slate-muted pointer-events-none absolute left-3 h-5 w-5"
          aria-hidden
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={query}
          placeholder="Start typing an Australian venue or address"
          onChange={(e) => {
            setVerified(false);
            setQuery(e.target.value);
            onChange(e.target.value);
            if (coords) onCoordsChange?.(null);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          className="border-border-subtle font-body text-body-md text-slate-ink focus:border-forest-emerald focus:ring-forest-emerald bg-card-bg w-full rounded border py-2.5 pr-10 pl-10 transition-colors focus:ring-1 focus:outline-none"
        />
        <span className="absolute right-3 inline-flex items-center">
          {loading ? (
            <Loader2
              className="text-slate-muted h-4 w-4 animate-spin"
              aria-hidden
            />
          ) : verified && valid ? (
            <CheckCircle2 className="text-forest-emerald h-4 w-4" aria-hidden />
          ) : null}
        </span>
      </div>

      {query.trim().length >= 3 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void toggleMapPreview()}
            className="font-label text-label-sm text-light-primary inline-flex items-center gap-1.5 hover:underline focus-visible:outline-none"
          >
            {locatingMap ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <MapIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {showMap ? "Hide map" : "View on map"}
          </button>
          <a
            href={mapsExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-label text-label-sm text-slate-muted hover:text-slate-ink inline-flex items-center gap-1 hover:underline"
          >
            Google Maps
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      )}

      {showMap && (
        <div className="border-border-subtle bg-canvas-bg overflow-hidden rounded-md border">
          {osmEmbedUrl ? (
            <iframe
              title="Venue location map"
              src={osmEmbedUrl}
              className="h-48 w-full border-0"
              loading="lazy"
            />
          ) : (
            <div className="flex h-32 flex-col items-center justify-center gap-2 px-4 text-center">
              <p className="font-body text-body-sm text-slate-muted">
                Select a suggested address above to pin coordinates, or open in
                Google Maps.
              </p>
              <a
                href={mapsExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-label text-label-sm text-light-primary inline-flex items-center gap-1 underline"
              >
                Open {query.trim()} in Google Maps
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          )}
          <div className="border-border-subtle bg-card-bg flex items-center justify-between gap-2 border-t px-3 py-2">
            <span className="font-body text-body-sm text-slate-muted truncate">
              {query.trim()}
            </span>
            <a
              href={mapsExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-label text-label-sm text-forest-emerald inline-flex shrink-0 items-center gap-1 hover:underline"
            >
              Open Maps
              <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </div>
        </div>
      )}

      {open && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="border-border-subtle bg-card-bg absolute top-11 z-30 mt-1 max-h-60 w-full overflow-auto rounded border shadow-sm"
        >
          {suggestions.map((suggestion) => (
            <li key={suggestion.id} role="option" aria-selected={false}>
              <button
                type="button"
                className={cn(
                  "font-body text-body-sm text-slate-ink hover:bg-light-surface-container-low w-full px-3 py-2.5 text-left",
                )}
                onClick={() => selectSuggestion(suggestion)}
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
