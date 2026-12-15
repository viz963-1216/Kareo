// Only the public read APIs are enabled for the public-resources release.
import { handler as providers } from "../../apps/api/src/functions/providers.ts";
import { handler as detail } from "../../apps/api/src/functions/providerDetail.ts";
import { handler as records } from "../../apps/api/src/functions/knowledgeRecords.ts";
import { handler as status } from "../../apps/api/src/functions/knowledgeStatus.ts";
import { handler as transport } from "../../apps/api/src/functions/externalServiceTransportation.ts";
import { publicRouter } from "./router.mjs";

export default { fetch: publicRouter({ providers, detail, records, status, transport }) };
