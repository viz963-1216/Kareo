// A-106-r1, checked 2026-12-18. SRC-001 page 1, rows 1–10, 特約服務區域.
// Preserve the original wording independently of the app's district list.
// Reconcile future directory revisions before replacing this baseline.
export const directory = "raw/臺北市居家服務機構一覽表_1150810更新.pdf";
export const sha256 = "347b8f8dfadf9cd58480a4c73b9c610f3b2046f1a39c11162b2edb43db5b42f0";
export const rows = [
  [1,"TP-HC-001","財團法人天主教失智老人社會福利基金會附設臺北市私立聖若瑟居家式服務類長期照顧服務機構","中正、萬華、大同、中山"],
  [2,"TP-HC-002","財團法人台北市立心慈善基金會附設臺北市私立立心居家式服務類長期照顧服務機構","中正、萬華、大同"],
  [3,"TP-HC-003","臺北市私立寬安居家長照機構","大安、中正、萬華、大同、中山"],
  [4,"TP-HC-004","財團法人中華民國佛教慈濟慈善事業基金會臺北市私立慈濟居家長照機構","臺北市全區"],
  [5,"TP-HC-005","中華民國紅十字會附設私立博愛居家長照機構","中正、萬華、大同、中山"],
  [6,"TP-HC-006","臺北市私立大心居家長照機構","文山、中正、萬華、大同"],
  [7,"TP-HC-007","有限責任臺北市全國照服員勞動合作社附設臺北市私立全方位居家長照機構","萬華區、中正區、大同區"],
  [8,"TP-HC-008","臺北市私立璞馨居家長照機構","中正、萬華、大同、中山"],
  [9,"TP-HC-009","紙飛機服務科技股份有限公司附設臺北市私立紙飛機居家長照機構","萬華、大同、中山、南港、內湖、信義、松山、大安、士林、北投"],
  [10,"TP-HC-010","私立愛吾愛居家長照機構","臺北市全區"],
];

const allTaipei = "中正、萬華、大同、中山、大安、信義、松山、文山、內湖、南港、士林、北投";
export function districtsFor(text) {
  return (text === "臺北市全區" ? allTaipei : text).split("、").map(d => d.replace(/區$/, "") + "區");
}
