import { Button } from "@webview/components/ui/Button";
import { Input } from "@webview/components/ui/Input";
import { useI18n } from "@webview/lib/I18n";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Milliseconds to wait after the last keystroke before searching. */
const DEBOUNCE_MS = 200;

/**
 * A search box that calls `onChange` once typing pauses, and at once when
 * cleared.
 */
export const SearchInput = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const change = (next: string, immediately = false): void => {
    setDraft(next);
    clearTimeout(timerRef.current);
    if (immediately) onChange(next);
    else timerRef.current = setTimeout(() => onChange(next), DEBOUNCE_MS);
  };

  return (
    <div className="relative w-full max-w-xs">
      <Search
        aria-hidden={true}
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        name="filter"
        value={draft}
        onChange={(event) => change(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft !== "" && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-0.5 right-0.5 size-7"
          onClick={() => change("", true)}
          aria-label={t("clearSearch")}
          title={t("clearSearch")}
        >
          <X />
        </Button>
      )}
    </div>
  );
};
