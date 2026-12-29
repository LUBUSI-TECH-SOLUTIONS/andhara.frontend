const FIRST_YEAR = 2022;

/** Años para filtrar, del más reciente al primero con ventas. */
export const getYearOptions = (currentYear = new Date().getFullYear()): number[] =>
  Array.from({ length: currentYear - FIRST_YEAR + 1 }, (_, i) => currentYear - i);
