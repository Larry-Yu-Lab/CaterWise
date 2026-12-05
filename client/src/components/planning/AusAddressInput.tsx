import { CheckCircle2, Loader2, MapPin } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Suggestion = {
  id: string;
  label: string;
};

type AusAddressInputProps = {
  value: string;
  onChange: (value: string) => void;
  valid: boolean;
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
  }[];
  return data.map((item) => ({
    id: String(item.place_id),
    label: item.display_name,
  }));
}

export function AusAddressInput({
  value,
  onChange,
  valid,
}: AusAddressInputProps) {
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);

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
    setSuggestions([]);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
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
          placeholder="Start typing an Australian address"
          onChange={(e) => {
            setVerified(false);
            setQuery(e.target.value);
            onChange(e.target.value);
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

      {open && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="border-border-subtle bg-card-bg absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded border shadow-sm"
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
