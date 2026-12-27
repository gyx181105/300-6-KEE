import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { S } from "../i18n";
import { useKbId } from "../kb";
import { Button } from "../ui";
import { Usage } from "./Resources";

export function PlanUsage() {
  const kbId = useKbId();
  const usage = useQuery({
    queryKey: ["kbResources", kbId],
    queryFn: () => api.kbResources(kbId),
    retry: false,
  });
  return (
    <div className="h-full overflow-y-auto u-scroll">
      <div className="mx-auto max-w-4xl px-4 sm:px-8 py-8 space-y-6 text-body">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-display font-semibold">{S.nav.usage}</h1>
          <Button
            size="sm"
            busy={usage.isFetching}
            onClick={() => usage.refetch()}
          >
            {S.nav.refresh}
          </Button>
        </header>
        <p className="text-ink-2">{S.nav.orgUsage}</p>
        {usage.isPending && <p>{S.nav.loading}</p>}
        {usage.error && <p role="alert">{usage.error.message}</p>}
        {usage.data && <Usage data={usage.data} />}
      </div>
    </div>
  );
}
