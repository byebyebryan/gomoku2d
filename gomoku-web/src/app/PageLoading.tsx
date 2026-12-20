import { useMessages } from "../i18n/Language";
import { shell } from "../i18n/shell";
import { useDocumentTitle } from "./useDocumentTitle";
import styles from "./App.module.css";

export function PageLoading({ message = "loading" }: {
  message?: Extract<keyof typeof shell.en, `loading${string}`>;
}) {
  const text = useMessages(shell)[message];
  useDocumentTitle(text);
  return <main aria-busy="true" className={styles.loading}>{text}</main>;
}
