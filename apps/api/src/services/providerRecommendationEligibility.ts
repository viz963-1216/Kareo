import type { Provider } from "../types/index.js";

// The catalog keeps official restrictions in publicInfo.notice. Apply them
// before sorting so directory entries cannot fill a recommendation slot.
export function hasRecommendationRestriction(provider: Pick<Provider, "publicInfo">): boolean {
  return /評鑑不合格|(?:暫停|停止)派案/.test(provider.publicInfo?.notice ?? "");
}
