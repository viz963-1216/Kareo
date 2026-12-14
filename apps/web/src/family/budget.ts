export type Quote = { unit: string; count: string };

export function subtotal({ unit, count }: Quote) {
  if (!/^\d{1,7}$/.test(unit) || !/^\d{1,3}$/.test(count) || Number(count) < 1) return null;
  return Number(unit) * Number(count);
}

// Only subtract a confirmed discount on the same basket, never a CMS ceiling.
export function budget(rows: Quote[], discount: string) {
  if (!rows.length) return { error: "請先選擇服務。" } as const;
  let gross = 0;
  for (const row of rows) {
    const amount = subtotal(row);
    if (amount === null) return { error: "請填完整每筆單價（0 至 9,999,999 元）和每月次數（1 至 999 次），限整數。" } as const;
    gross += amount;
  }
  if (!discount.trim()) return { gross, net: null } as const;
  if (!/^\d{1,11}$/.test(discount) || Number(discount) > gross)
    return { error: "折抵金額請填非負整數，且不能超過本月合計。" } as const;
  return { gross, net: gross - Number(discount) } as const;
}
