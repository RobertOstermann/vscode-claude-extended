import { AccountsSection } from "@webview/components/AccountsSection";
import { Header } from "@webview/components/Header";
import { UsageSection } from "@webview/components/UsageSection";
import type { I18n } from "@webview/lib/I18n";
import { createTranslate, I18nContext } from "@webview/lib/I18n";
import { postMessage } from "@webview/lib/vscode";
import { useEffect, useMemo, useState } from "react";

import type {
  DashboardAccounts,
  DashboardUsage,
  HostMessage,
  KeepAwakeState,
} from "@/dashboard/protocol";
import { DEFAULT_RANGE } from "@/dashboard/protocol";
import { ALL_ACCOUNTS } from "@/usage/attribution";
import type { UsageRange } from "@/usage/types";

export const App = () => {
  const [i18n, setI18n] = useState<I18n | undefined>(undefined);
  const [range, setRange] = useState<UsageRange>(DEFAULT_RANGE);
  const [accounts, setAccounts] = useState<DashboardAccounts | undefined>(
    undefined,
  );
  const [usage, setUsage] = useState<DashboardUsage>({ status: "loading" });

  const [nowMs, setNowMs] = useState(() => Date.now());

  const [keepAwake, setKeepAwake] = useState<KeepAwakeState | undefined>(
    undefined,
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent<HostMessage>): void => {
      const message = event.data;
      switch (message.type) {
        case "init":
          setI18n({
            t: createTranslate(message.labels),
            locale: message.locale,
          });
          setRange(message.range);
          break;
        case "accounts":
          setAccounts(message.accounts);
          setNowMs(Date.now());
          break;
        case "usage":
          setUsage(message.usage);
          break;
        case "keepAwake":
          setKeepAwake(message.state);
          break;
      }
    };
    window.addEventListener("message", onMessage);
    postMessage({ type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Update the time every minute, so countdowns and ages keep moving
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const busy = useMemo(
    () => usage.status === "loading" || accounts?.refreshing === true,
    [usage.status, accounts?.refreshing],
  );

  if (!i18n) return null;

  return (
    <I18nContext value={i18n}>
      <main className="mx-auto max-w-6xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        <Header
          range={range}
          busy={busy}
          onRangeChange={(next) => {
            setRange(next);
            postMessage({ type: "setRange", range: next });
          }}
          onRefresh={() => postMessage({ type: "refresh" })}
          keepAwake={keepAwake}
          onKeepAwakeChange={(enabled) =>
            postMessage({ type: "setKeepAwake", enabled })
          }
          accountOptions={
            usage.status === "ready" ? usage.accountOptions : undefined
          }
          accountFilter={
            usage.status === "ready" ? usage.accountFilter : ALL_ACCOUNTS
          }
          onAccountFilterChange={(filter) =>
            postMessage({ type: "setAccountFilter", filter })
          }
        />
        {accounts && <AccountsSection data={accounts} nowMs={nowMs} />}
        <UsageSection usage={usage} />
      </main>
    </I18nContext>
  );
};
