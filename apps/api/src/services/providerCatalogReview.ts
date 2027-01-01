import review from "../../../../data/providers/provider-catalog-review.json";
import type { Provider } from "../types/index.js";

type Review = { source: keyof typeof review.sources; notice: string; phone?: string };
const reviews = new Map(Object.entries(review.providers) as Array<[string, Review]>);

// Apply the verified notices to both the imported directory and the bundled public preview.
export function reviewedProviderFields(id: string, phone: Provider["phone"], publicInfo?: Provider["publicInfo"]): Pick<Provider, "phone" | "publicInfo"> {
  const correction = reviews.get(id);
  if (!correction) return { phone, ...(publicInfo ? { publicInfo } : {}) };
  return {
    phone: correction.phone ?? phone,
    publicInfo: {
      assistivePrograms: publicInfo?.assistivePrograms ?? [],
      publicServices: publicInfo?.publicServices ?? [],
      notice: correction.notice,
      sourceUrl: review.sources[correction.source],
      checkedAt: review.checkedAt,
    },
  };
}
