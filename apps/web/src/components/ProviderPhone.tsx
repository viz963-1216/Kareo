export function ProviderPhone({ phone }: { phone: string | null }) {
  if (!phone) return <>電話待確認</>;
  const extension = /^(0[2-8]-[\d-]+)#(\d+)$/.exec(phone);
  if (!extension) return <a href={`tel:${phone}`}>{phone}</a>;

  const [, number, digits] = extension;
  const internationalNumber = `+886${number.slice(1).replaceAll("-", "")}`;
  return <a href={`tel:${internationalNumber};ext=${digits}`}>{number} 分機 {digits}</a>;
}
