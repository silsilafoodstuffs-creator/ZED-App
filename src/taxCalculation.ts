export type TaxCalculationInput = {
  taxBase: number;
  quantity: number;
  conversionFactor: number;
  collectionUnit?: string | null;
  baseUnit?: string | null;
  taxStatus?: "taxable" | "exempt" | "under_review" | string | null;
  vatRate?: number | null;
  tableRate?: number | null;
  fixedTableAmount?: number | null;
  legacyTaxRate?: number | null;
  taxEnabled?: boolean;
};

export type TaxCalculationResult = {
  baseQuantity: number;
  vatRate: number;
  tableRate: number;
  vatAmount: number;
  tableTaxAmount: number;
  totalTax: number;
};

const nonNegative = (value: number | null | undefined) =>
  Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;

const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateLineTax(input: TaxCalculationInput): TaxCalculationResult {
  const quantity = nonNegative(input.quantity);
  const conversionFactor = nonNegative(input.conversionFactor);
  const baseQuantity = quantity * conversionFactor;
  const taxBase = nonNegative(input.taxBase);
  const status = input.taxStatus || "under_review";
  const enabled = input.taxEnabled !== false;

  const legacyRate =
    status === "under_review" &&
    nonNegative(input.vatRate) === 0 &&
    nonNegative(input.tableRate) === 0
      ? nonNegative(input.legacyTaxRate)
      : 0;

  const vatRate = enabled
    ? status === "taxable"
      ? nonNegative(input.vatRate)
      : legacyRate
    : 0;
  const tableRate = enabled && status === "taxable"
    ? nonNegative(input.tableRate)
    : 0;

  const collectionUnit = String(input.collectionUnit || "value").toLowerCase();
  const baseUnit = String(input.baseUnit || "").toLowerCase();
  const isKg = /^(كجم|كيلوجرام|كيلو جرام|kg)$/.test(baseUnit);
  const isLiter = /^(لتر|liter|litre|l)$/.test(baseUnit);

  const fixedTaxUnits =
    collectionUnit === "unit"
      ? baseQuantity
      : collectionUnit === "kg" && isKg
        ? baseQuantity
        : collectionUnit === "liter" && isLiter
          ? baseQuantity
          : 0;

  const vatAmount = round2(taxBase * vatRate / 100);
  const tableTaxAmount = round2(
    taxBase * tableRate / 100 +
    (enabled && status === "taxable"
      ? fixedTaxUnits * nonNegative(input.fixedTableAmount)
      : 0)
  );

  return {
    baseQuantity,
    vatRate,
    tableRate,
    vatAmount,
    tableTaxAmount,
    totalTax: round2(vatAmount + tableTaxAmount)
  };
}
