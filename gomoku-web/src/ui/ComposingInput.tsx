import { useRef, useState, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "onChange" | "value" | "maxLength"> & {
  value: string;
  onCommit: (value: string) => void;
  limit?: number;
};

// Names can be saved on every edit. Keep unfinished IME text local until
// the user confirms it, and apply any code-point limit only to committed text.
export function ComposingInput({ value, onCommit, limit, ...props }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const composing = useRef(false);
  const commit = (text: string) => {
    const next = limit === undefined ? text : Array.from(text).slice(0, limit).join("");
    if (next !== value) onCommit(next);
  };
  return (
    <input
      {...props}
      value={draft ?? value}
      onCompositionStart={(event) => {
        composing.current = true;
        setDraft(event.currentTarget.value);
      }}
      onChange={(event) => {
        const text = event.currentTarget.value;
        if (composing.current || (event.nativeEvent as InputEvent).isComposing) setDraft(text);
        else commit(text);
      }}
      onCompositionEnd={(event) => {
        if (composing.current) commit(event.currentTarget.value);
        composing.current = false;
        setDraft(null);
      }}
      onBlur={() => {
        composing.current = false;
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) {
          event.stopPropagation();
        }
      }}
    />
  );
}
