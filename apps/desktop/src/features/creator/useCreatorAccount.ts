import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";

/** Account refresh invalidates synchronously, before an old reply can expose actions. */
export function useCreatorAccount(): string | null {
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => {
    let generation = 0, alive = true;
    const read = () => {
      const at = ++generation; setAccount(null);
      void api.nexcutAccountStatus().then(value => {
        if (alive && at === generation) setAccount(value.loggedIn ? value.user?.id ?? null : null);
      }).catch(() => { if (alive && at === generation) setAccount(null); });
    };
    read(); window.addEventListener(ACCOUNT_EVENT, read);
    return () => { alive = false; generation++; window.removeEventListener(ACCOUNT_EVENT, read); };
  }, []);
  return account;
}

