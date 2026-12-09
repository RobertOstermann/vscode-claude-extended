import {
  ModelShare,
  ModelsTable,
  ProjectsTable,
  SessionsTable,
  TokenBreakdown,
} from "@webview/components/Breakdown";
import { DailyChart } from "@webview/components/DailyChart";
import { StatCards } from "@webview/components/StatCards";
import { Alert } from "@webview/components/ui/Alert";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@webview/components/ui/Card";
import { Skeleton } from "@webview/components/ui/Skeleton";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@webview/components/ui/Tabs";
import { useI18n } from "@webview/lib/I18n";
import { CircleAlert, Info } from "lucide-react";

import type { DashboardUsage } from "@/dashboard/protocol";

export const UsageSection = ({ usage }: { usage: DashboardUsage }) => {
  const { t } = useI18n();

  if (usage.status === "loading") {
    return (
      <section className="space-y-3" aria-busy="true">
        <p className="text-xs text-muted-foreground">{t("scanning")}</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-60" />
      </section>
    );
  }

  if (usage.status === "error") {
    return (
      <Alert tone="error">
        <CircleAlert />
        {t("scanError", usage.message)}
      </Alert>
    );
  }

  const { summary } = usage;
  if (summary.totals.requests === 0) {
    return (
      <div className="space-y-3">
        <StatCards summary={summary} />
        <Alert tone="info">
          <Info />
          {t("noUsage")}
        </Alert>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <StatCards summary={summary} />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsIndicator />
          <TabsTab value="overview">{t("tabOverview")}</TabsTab>
          <TabsTab value="models">{t("tabModels")}</TabsTab>
          <TabsTab value="projects">{t("tabProjects")}</TabsTab>
          <TabsTab value="sessions">{t("tabSessions")}</TabsTab>
        </TabsList>

        <TabsPanel value="overview" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>{t("dailyCost")}</CardTitle>
            </CardHeader>
            <CardContent>
              <DailyChart
                days={summary.days}
                models={summary.models.map((model) => model.model)}
              />
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("costByModel")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ModelShare summary={summary} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t("tokenBreakdown")}</CardTitle>
              </CardHeader>
              <CardContent>
                <TokenBreakdown totals={summary.totals} />
              </CardContent>
            </Card>
          </div>
        </TabsPanel>

        <TabsPanel value="models">
          <Card>
            <CardContent>
              <ModelsTable summary={summary} />
            </CardContent>
          </Card>
        </TabsPanel>
        <TabsPanel value="projects">
          <Card>
            <CardContent>
              <ProjectsTable summary={summary} />
            </CardContent>
          </Card>
        </TabsPanel>
        <TabsPanel value="sessions">
          <Card>
            <CardHeader>
              <CardTitle>{t("topSessions")}</CardTitle>
            </CardHeader>
            <CardContent>
              <SessionsTable summary={summary} />
            </CardContent>
          </Card>
        </TabsPanel>
      </Tabs>

      <div className="space-y-1 text-[11px] text-muted-foreground">
        {summary.totals.unpricedRequests > 0 && (
          <p>{t("unpricedNote", summary.totals.unpricedRequests)}</p>
        )}
        <p>{t("costNote")}</p>
      </div>
    </section>
  );
};
