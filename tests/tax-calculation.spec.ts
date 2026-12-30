import { expect, test } from "@playwright/test";
import { calculateLineTax } from "../src/taxCalculation";

test("standard VAT is calculated independently", () => {
  const result = calculateLineTax({
    taxBase: 100, quantity: 1, conversionFactor: 1,
    taxStatus: "taxable", vatRate: 14, tableRate: 0
  });
  expect(result.vatAmount).toBe(14);
  expect(result.tableTaxAmount).toBe(0);
  expect(result.totalTax).toBe(14);
});

test("VAT and percentage table tax are additive, not substituted", () => {
  const result = calculateLineTax({
    taxBase: 200, quantity: 1, conversionFactor: 1,
    taxStatus: "taxable", vatRate: 14, tableRate: 5
  });
  expect(result.vatAmount).toBe(28);
  expect(result.tableTaxAmount).toBe(10);
  expect(result.totalTax).toBe(38);
});

test("fixed per-unit table tax follows the selected unit conversion", () => {
  const result = calculateLineTax({
    taxBase: 100, quantity: 3, conversionFactor: 12,
    collectionUnit: "unit", baseUnit: "قطعة", taxStatus: "taxable",
    vatRate: 14, tableRate: 0, fixedTableAmount: 0.5
  });
  expect(result.baseQuantity).toBe(36);
  expect(result.tableTaxAmount).toBe(18);
  expect(result.totalTax).toBe(32);
});

test("fixed per-kilogram table tax uses converted base quantity", () => {
  const result = calculateLineTax({
    taxBase: 50, quantity: 4, conversionFactor: 0.25,
    collectionUnit: "kg", baseUnit: "كجم", taxStatus: "taxable",
    vatRate: 14, tableRate: 0, fixedTableAmount: 2
  });
  expect(result.baseQuantity).toBe(1);
  expect(result.tableTaxAmount).toBe(2);
  expect(result.totalTax).toBe(9);
});

test("fixed tax is not applied when the base unit does not match its collection unit", () => {
  const result = calculateLineTax({
    taxBase: 50, quantity: 4, conversionFactor: 1,
    collectionUnit: "kg", baseUnit: "عبوة", taxStatus: "taxable",
    vatRate: 14, tableRate: 0, fixedTableAmount: 2
  });
  expect(result.tableTaxAmount).toBe(0);
  expect(result.totalTax).toBe(7);
});

test("exempt goods receive no VAT or table tax", () => {
  const result = calculateLineTax({
    taxBase: 100, quantity: 1, conversionFactor: 1,
    collectionUnit: "unit", taxStatus: "exempt",
    vatRate: 0, tableRate: 0, fixedTableAmount: 5
  });
  expect(result.totalTax).toBe(0);
});

test("non-tax sales invoices suppress tax while purchase tax remains enabled by caller", () => {
  const nonTaxSalesInvoice = calculateLineTax({
    taxBase: 100, quantity: 1, conversionFactor: 1,
    taxStatus: "taxable", vatRate: 14, tableRate: 5, taxEnabled: false
  });
  const purchaseInvoice = calculateLineTax({
    taxBase: 100, quantity: 1, conversionFactor: 1,
    taxStatus: "taxable", vatRate: 14, tableRate: 5, taxEnabled: true
  });
  expect(nonTaxSalesInvoice.totalTax).toBe(0);
  expect(purchaseInvoice.totalTax).toBe(19);
});

test("legacy rate is used only for under-review items without split rates", () => {
  const result = calculateLineTax({
    taxBase: 100, quantity: 1, conversionFactor: 1,
    taxStatus: "under_review", vatRate: 0, tableRate: 0, legacyTaxRate: 14
  });
  expect(result.vatRate).toBe(14);
  expect(result.totalTax).toBe(14);
});

test("12-decimal unit conversion precision is retained for fixed per-unit tax", () => {
  const result = calculateLineTax({
    taxBase: 0, quantity: 3, conversionFactor: 0.333333333333,
    collectionUnit: "unit", baseUnit: "قطعة", taxStatus: "taxable",
    vatRate: 0, tableRate: 0, fixedTableAmount: 0.07
  });
  expect(result.baseQuantity).toBeCloseTo(0.999999999999, 12);
  expect(result.tableTaxAmount).toBe(0.07);
});

test("fixed per-liter table tax uses the selected unit conversion", () => {
  const result = calculateLineTax({
    taxBase: 0, quantity: 2, conversionFactor: 0.75,
    collectionUnit: "liter", baseUnit: "لتر", taxStatus: "taxable",
    vatRate: 0, tableRate: 0, fixedTableAmount: 1.25
  });
  expect(result.baseQuantity).toBe(1.5);
  expect(result.tableTaxAmount).toBe(1.88);
});
