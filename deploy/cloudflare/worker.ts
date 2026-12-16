// Only the public read APIs are enabled for the public-resources release.
import { handler as providers } from "../../apps/api/src/functions/providers.ts";
import { handler as detail } from "../../apps/api/src/functions/providerDetail.ts";
import { handler as records } from "../../apps/api/src/functions/knowledgeRecords.ts";
import { handler as status } from "../../apps/api/src/functions/knowledgeStatus.ts";
import { handler as transport } from "../../apps/api/src/functions/externalServiceTransportation.ts";
import { publicRouter } from "./router.mjs";

import sources from "./watch-sources.json";
import { check,slot,summarize } from "./watch.mjs";

export default {
  async scheduled(event,env) {
    const minute=slot(event.scheduledTime);
    if(minute===295){
      await summarize(sources,env.LAW_WATCH,event.scheduledTime);
      return;
    }
    const source=sources[minute];
    if(!source) return;
    if(await check(source,env.LAW_WATCH,event.scheduledTime)==="FAILED")
      throw Error("Official source unavailable. Check LAW_WATCH report.");
  },
  fetch: publicRouter({ providers, detail, records, status, transport }) };
