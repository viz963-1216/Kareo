// Offline acceptance entry only. Not referenced by the public Wrangler configuration.
import { privateRouter } from "./private-router.mjs";
import {handler as consent} from "../../apps/api/src/functions/consent.ts";
import {handler as assessment} from "../../apps/api/src/functions/assessment.ts";
import {handler as recommendations} from "../../apps/api/src/functions/recommendations.ts";
import {handler as leads} from "../../apps/api/src/functions/leads.ts";
import {handler as adminSession} from "../../apps/api/src/functions/adminSession.ts";
import {handler as adminKnowledgeStatus} from "../../apps/api/src/functions/adminKnowledgeStatus.ts";
import {handler as adminKnowledgeChanges} from "../../apps/api/src/functions/adminKnowledgeChanges.ts";
import {handler as adminKnowledgeChangeDismiss} from "../../apps/api/src/functions/adminKnowledgeChangeDismiss.ts";
import {handler as adminKnowledgeRecords} from "../../apps/api/src/functions/adminKnowledgeRecords.ts";
import {handler as adminKnowledgeRecordDecision} from "../../apps/api/src/functions/adminKnowledgeRecordDecision.ts";
import {handler as adminKnowledgePublishPreview} from "../../apps/api/src/functions/adminKnowledgePublishPreview.ts";
import {handler as adminKnowledgePublish} from "../../apps/api/src/functions/adminKnowledgePublish.ts";
import {handler as adminKnowledgeRestorableVersions} from "../../apps/api/src/functions/adminKnowledgeRestorableVersions.ts";
import {handler as adminKnowledgeWithdraw} from "../../apps/api/src/functions/adminKnowledgeWithdraw.ts";
import {handler as session} from "../../apps/api/src/functions/session.ts";
import {handler as consentWithdraw} from "../../apps/api/src/functions/consentWithdraw.ts";

export default {fetch:privateRouter({
  session,
  consent,
  consentWithdraw,
  assessment,
  recommendations,
  leads,
  adminSession,
  adminKnowledgeStatus,
  adminKnowledgeChanges,
  adminKnowledgeChangeDismiss,
  adminKnowledgeRecords,
  adminKnowledgeRecordDecision,
  adminKnowledgePublishPreview,
  adminKnowledgePublish,
  adminKnowledgeRestorableVersions,
  adminKnowledgeWithdraw
})};
