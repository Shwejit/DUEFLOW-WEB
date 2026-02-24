import { useEffect, useState } from "react";

export function getCurrency() {
  const saved = localStorage.getItem("dueflow_currency");
  return saved === "USD" ? "USD" : "INR";
}

export function getCurrencySymbol(currency = getCurrency()) {
  return currency === "USD" ? "$" : "Rs ";
}

export function formatMoney(value, currency = getCurrency(), digits = 2) {
  return `${getCurrencySymbol(currency)}${Number(value || 0).toFixed(digits)}`;
}

export function useCurrency() {
  const [currency, setCurrency] = useState(getCurrency());

  useEffect(() => {
    const sync = () => setCurrency(getCurrency());
    window.addEventListener("storage", sync);
    window.addEventListener("dueflow-currency-change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("dueflow-currency-change", sync);
    };
  }, []);

  return currency;
}
