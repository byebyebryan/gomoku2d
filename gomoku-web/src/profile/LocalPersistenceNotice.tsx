import { useStore } from "zustand";

import { useMessages } from "../i18n/Language";
import { home } from "../i18n/home";
import { localPersistenceStore } from "./local_profile_store";
import styles from "./LocalPersistenceNotice.module.css";

export function LocalPersistenceNotice() {
  const t = useMessages(home);
  const available = useStore(localPersistenceStore, (state) => state.available);
  const reason = useStore(localPersistenceStore, (state) => state.reason);
  if (available) return null;

  return (
    <p className={styles.notice} role="status">
      {reason === "changed" ? t.changed : t.noStorage}
    </p>
  );
}
