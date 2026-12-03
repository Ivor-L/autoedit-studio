import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { breakdownClient, checkedBreakdownAdmission } from "./breakdown";
import { ErrorNote, openExternal } from "./FactoryParts";
import { useFactoryBoardText } from "./factoryBoardText";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { useFactoryText } from "./text";

/** A retained free source is not paid authorization. Only this explicit retry admits work. */
export function LinkCreditActions({ sourceId, onChanged }: { sourceId: string; onChanged: () => void }) {
  const tx = useFactoryBoardText(), common = useFactoryText(), scope = useProfileScope();
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const alive = useRef(true), locked = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async (retry: boolean) => {
    if (locked.current || !scopeIsCurrent(scope)) return;
    const owner = profileScope();
    locked.current = true; setBusy(true); setError(null);
    try {
      if (retry) {
        checkedBreakdownAdmission(await breakdownClient.start(sourceId), sourceId);
        if (alive.current && scopeIsCurrent(owner)) onChanged();
      } else {
        const account = await api.nexcutAccountStatus();
        if (alive.current && scopeIsCurrent(owner) && account.loggedIn && account.user?.id === owner.accountId && account.rechargeUrl) openExternal(account.rechargeUrl);
      }
    } catch (failure) { if (alive.current && scopeIsCurrent(owner)) setError(failure); }
    finally { locked.current = false; if (alive.current && scopeIsCurrent(owner)) setBusy(false); }
  };
  return <div className="iteration-link-credit-actions">
    <ErrorNote error={error} tx={common} />
    <div className="iteration-topic-meta">
      <Button size="sm" disabled={busy} data-action="recharge-link" onClick={() => void run(false)}>{tx.recharge}</Button>
      <Button size="sm" disabled={busy} data-action="retry-credit-link" onClick={() => void run(true)}>{tx.retry}</Button>
    </div>
  </div>;
}
