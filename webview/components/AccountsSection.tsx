import { Alert } from "@webview/components/ui/Alert";
import { Badge } from "@webview/components/ui/Badge";
import { Button } from "@webview/components/ui/Button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@webview/components/ui/Card";
import { Progress } from "@webview/components/ui/Progress";
import { Skeleton } from "@webview/components/ui/Skeleton";
import { formatCost, usageTone } from "@webview/lib/format";
import { useI18n } from "@webview/lib/I18n";
import { postMessage } from "@webview/lib/vscode";
import { cn } from "cn";
import {
  ArrowLeftRight,
  CircleAlert,
  Clock,
  Download,
  History,
  Info,
  KeyRound,
  Plus,
  ScrollText,
  TriangleAlert,
} from "lucide-react";

import { formatClock, formatDuration } from "@/common/format";
import type {
  DashboardAccount,
  DashboardAccounts,
  DashboardWindow,
} from "@/dashboard/protocol";

const toneText = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
} as const;

const WindowRow = ({
  window,
  thresholds,
  nowMs,
}: {
  window: DashboardWindow;
  thresholds: DashboardAccounts["thresholds"];
  nowMs: number;
}) => {
  const { t, locale } = useI18n();
  const tone =
    window.pct === undefined ? undefined : usageTone(window.pct, thresholds);
  const details: string[] = [];
  if (window.pct === undefined && window.unknownText) {
    details.push(window.unknownText);
  }
  if (window.resetsAtMs !== undefined && window.pct !== undefined) {
    details.push(
      t(
        "resets",
        formatClock(window.resetsAtMs, nowMs, locale),
        formatDuration(window.resetsAtMs - nowMs),
      ),
    );
  }
  if (window.expectedPct !== undefined) {
    details.push(t("expectedByNow", window.expectedPct));
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{window.label}</span>
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            tone ? toneText[tone] : "text-muted-foreground",
          )}
        >
          {window.pct === undefined ? "--" : `${window.pct}%`}
        </span>
      </div>
      <Progress
        value={window.pct ?? 0}
        tone={tone ?? "muted"}
        marker={window.expectedPct}
        label={window.label}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        {details.map((text) => (
          <span key={text}>{text}</span>
        ))}
        {window.willLastToReset === false ? (
          <Badge variant="destructive">
            <TriangleAlert className="size-3" />
            {window.projectedExhaustionAtMs !== undefined
              ? t(
                  "runOutAround",
                  formatClock(window.projectedExhaustionAtMs, nowMs, locale),
                )
              : t("runOutBeforeReset")}
          </Badge>
        ) : (
          window.aheadOfPace && (
            <Badge variant="warning">{t("aheadOfPace")}</Badge>
          )
        )}
      </div>
    </div>
  );
};

const CostRows = ({ account }: { account: DashboardAccount }) => {
  const { t, locale } = useI18n();
  const { cost } = account;
  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">{t("noLimitsNote")}</p>
      {cost && (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-2">
          {(
            [
              ["costToday", cost.today],
              ["cost7Days", cost.week],
              ["cost30Days", cost.month],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-[11px] text-muted-foreground">{t(key)}</dt>
              <dd className="text-sm font-semibold tabular-nums">
                {formatCost(value, locale)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
};

const AccountCard = ({
  account,
  thresholds,
  nowMs,
}: {
  account: DashboardAccount;
  thresholds: DashboardAccounts["thresholds"];
  nowMs: number;
}) => {
  const { t, locale } = useI18n();
  const { notice } = account;

  return (
    <Card className={cn(account.active && "border-success/40")}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  account.active ? "bg-success" : "bg-muted-foreground/40",
                )}
              />
              <span className="truncate">{account.name}</span>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              {account.active && <Badge variant="success">{t("active")}</Badge>}
              {account.disabled && (
                <Badge variant="outline">{t("disabled")}</Badge>
              )}
              {account.organization && (
                <Badge variant="outline">{account.organization}</Badge>
              )}
              {account.plan && <Badge>{account.plan}</Badge>}
            </div>
          </div>
          {!account.active && !account.disabled && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                postMessage({ type: "switchAccount", number: account.number })
              }
            >
              <ArrowLeftRight />
              {t("switchAccount")}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {account.enterprise && <CostRows account={account} />}
        {account.windows.map((window) => (
          <WindowRow
            key={`${window.id}-${window.label}`}
            window={window}
            thresholds={thresholds}
            nowMs={nowMs}
          />
        ))}

        {notice && (
          <Alert tone={notice.tone}>
            {notice.tone === "error" ? <CircleAlert /> : <Info />}
            <span className="flex-1">{notice.text}</span>
            {notice.action === "signIn" && (
              <Button
                size="sm"
                onClick={() =>
                  postMessage({ type: "signIn", number: account.number })
                }
              >
                <KeyRound />
                {t("signInAgain")}
              </Button>
            )}
          </Alert>
        )}

        {(account.updatedAtMs !== undefined ||
          account.staleSinceMs !== undefined ||
          account.loginExpiresAtMs !== undefined ||
          account.planExpired) && (
          <div className="space-y-1 text-[11px]">
            {account.staleSinceMs !== undefined ? (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <History className="size-3" />
                {t("readingFrom", formatDuration(nowMs - account.staleSinceMs))}
              </p>
            ) : (
              account.updatedAtMs !== undefined && (
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3" />
                  {t(
                    "updatedAt",
                    formatClock(account.updatedAtMs, nowMs, locale),
                  )}
                </p>
              )
            )}
            {account.loginExpiresAtMs !== undefined && (
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="flex items-center gap-1.5 text-warning">
                  <KeyRound className="size-3" />
                  {t(
                    "loginExpires",
                    formatClock(account.loginExpiresAtMs, nowMs, locale),
                  )}
                </p>
                {/* The notice of an expired login already has the button */}
                {notice?.action !== "signIn" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      postMessage({ type: "signIn", number: account.number })
                    }
                  >
                    {t("signInAgain")}
                  </Button>
                )}
              </div>
            )}
            {account.planExpired && (
              <p className="flex items-center gap-1.5 text-destructive">
                <CircleAlert className="size-3" />
                {t("planExpired")}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const ProblemAlert = ({
  problem,
}: {
  problem: NonNullable<DashboardAccounts["problem"]>;
}) => {
  const { t } = useI18n();
  return (
    <Alert tone="warning">
      <TriangleAlert />
      <span className="flex-1">{problem.text}</span>
      {problem.kind === "not-installed" ? (
        <Button size="sm" onClick={() => postMessage({ type: "installCswap" })}>
          <Download />
          {t("installCswap")}
        </Button>
      ) : problem.kind === "no-accounts" ? (
        <Button size="sm" onClick={() => postMessage({ type: "addAccount" })}>
          <Plus />
          {t("signInToAccount")}
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => postMessage({ type: "showOutput" })}
        >
          <ScrollText />
          {t("showLog")}
        </Button>
      )}
    </Alert>
  );
};

export const AccountsSection = ({
  data,
  nowMs,
}: {
  data: DashboardAccounts;
  nowMs: number;
}) => {
  const { t } = useI18n();
  return (
    <section className="space-y-3" aria-labelledby="accounts-heading">
      <div className="flex items-center justify-between">
        <h2
          id="accounts-heading"
          className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {t("accounts")}
        </h2>
        {data.accounts.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => postMessage({ type: "addAccount" })}
          >
            <Plus />
            {t("addAccount")}
          </Button>
        )}
      </div>
      {data.problem && <ProblemAlert problem={data.problem} />}
      {data.loading && data.accounts.length === 0 ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3">
          {data.accounts.map((account) => (
            <AccountCard
              key={account.number}
              account={account}
              thresholds={data.thresholds}
              nowMs={nowMs}
            />
          ))}
        </div>
      )}
    </section>
  );
};
