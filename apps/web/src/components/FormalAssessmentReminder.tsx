// PRODUCT_SPEC §34: the same reminder stays at the bottom of the page or its active dialog.
export const FORMAL_ASSESSMENT_REMINDER =
  "本平台提供的結果僅為初步預估，不代表正式長照資格、長照等級或補助核定結果。實際資格、服務內容與補助，仍應由 1966 或所在地長期照顧管理中心進行正式評估確認。";

export function FormalAssessmentReminder() {
  return (
    <p className="footer-reminder">
      <strong>正式評估提醒：</strong>
      {FORMAL_ASSESSMENT_REMINDER.split("1966")[0]}<a href="tel:1966" aria-label="撥打長照專線 1966">1966</a>{FORMAL_ASSESSMENT_REMINDER.split("1966")[1]}
    </p>
  );
}
