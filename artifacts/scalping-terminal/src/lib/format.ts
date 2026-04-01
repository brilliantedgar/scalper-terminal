export function formatPrice(price: number, symbol: string) {
  const decimals = symbol === "XAUUSD" ? 2 : 4;
  return price.toFixed(decimals);
}

export function formatPriceCompact(price: number) {
  if (price >= 10000) return price.toFixed(1);
  if (price >= 100) return price.toFixed(2);
  if (price >= 1) return price.toFixed(3);
  return price.toFixed(4);
}

export function formatDate(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
