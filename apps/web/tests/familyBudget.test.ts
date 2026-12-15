import test from "node:test";
import assert from "node:assert/strict";
import { budget, subtotal } from "../src/family/budget.ts";

const rows = [{ unit: "300", count: "12" }, { unit: "450", count: "2" }];
test("多項服務依月次數加總", () => assert.deepEqual(budget(rows, "1500"), { gross: 4500, net: 3000 }));
test("未知折抵不顯示自付額", () => assert.equal(budget(rows, "").net, null));
test("無折抵與全額折抵", () => {
  assert.equal(budget(rows, "0").net, 4500);
  assert.equal(budget(rows, "4500").net, 0);
});
test("折抵不能超額、負數或非整數", () => {
  for (const value of ["4501", "-10", "3.5", "1e2"]) assert.ok(budget(rows, value).error);
});
test("空清單與未填完的服務不產生誤導性小計", () => {
  assert.ok(budget([], "").error);
  for (const unit of ["", " ", "30.5", "-1", "1e2", "10000000"]) assert.ok(budget([...rows, { unit, count: "1" }], "").error);
});
test("次數範圍和零元報價", () => {
  for (const count of ["", "0", "-1", "2.5", "1000"]) assert.equal(subtotal({ unit: "20", count }), null);
  assert.equal(subtotal({ unit: "0", count: "999" }), 0);
});
