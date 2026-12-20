import { useEffect } from "react";

import { useMessages } from "../i18n/Language";
import { shell } from "../i18n/shell";

export function useDocumentTitle(...[page, summary]: [string] | [undefined, string]): void {
  const { gameTitle } = useMessages(shell);
  useEffect(() => {
    document.title = page ? `${page} | ${gameTitle}` : `${gameTitle} — ${summary}`;
  }, [page, summary, gameTitle]);
}
