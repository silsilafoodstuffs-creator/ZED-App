import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const taxonomyPath = new URL("../data/egypt-retail-taxonomy.json", import.meta.url);
const taxonomy = JSON.parse(await readFile(fileURLToPath(taxonomyPath), "utf8"));
const expectedActivityCount = 20;
const expectedGroceryCategoryCount = 25;
const forbiddenFields = new Set([
  "barcode",
  "brand",
  "manufacturer",
  "price",
  "purchase_price",
  "sale_price",
  "stock",
  "supplier"
]);
const activityKeys = new Set();
let categoryCount = 0;
let leafCount = 0;

assert.equal(taxonomy.schema_version, 1, "Unsupported taxonomy schema version");
assert.equal(taxonomy.reference_only, true, "This dataset must remain reference-only");
assert.equal(Array.isArray(taxonomy.activities), true, "Activities must be an array");
assert.equal(taxonomy.activities.length, expectedActivityCount, "Unexpected activity count");

for (const activity of taxonomy.activities) {
  assert.ok(activity.key && activity.name_ar, "Every activity needs a key and Arabic name");
  assert.ok(!activityKeys.has(activity.key), `Duplicate activity key: ${activity.key}`);
  activityKeys.add(activity.key);
  assert.ok(Array.isArray(activity.categories) && activity.categories.length, `Missing categories for ${activity.key}`);

  const keysInActivity = new Set();
  const visit = (categories, depth) => {
    for (const category of categories) {
      assert.ok(category.key && category.name_ar, `Missing key or Arabic name in ${activity.key}`);
      assert.ok(!keysInActivity.has(category.key), `Duplicate category key in ${activity.key}: ${category.key}`);
      keysInActivity.add(category.key);
      assert.ok(!Object.keys(category).some(key => forbiddenFields.has(key)), `Commercial data is not allowed in ${category.key}`);
      assert.ok(depth <= 3, `Category depth exceeds ERP's three-level reference tree: ${category.key}`);
      categoryCount += 1;

      const children = category.children ?? [];
      assert.ok(Array.isArray(children), `Children must be an array in ${category.key}`);
      if (depth < 3) assert.ok(children.length, `Incomplete hierarchy at ${category.key}`);
      if (depth === 3) {
        assert.equal(children.length, 0, `Unexpected fourth-level category under ${category.key}`);
        leafCount += 1;
      } else {
        visit(children, depth + 1);
      }
    }
  };

  visit(activity.categories, 1);
}

const grocery = taxonomy.activities.find(activity => activity.key === "food-grocery");
assert.ok(grocery, "Missing Egyptian grocery taxonomy");
assert.equal(grocery.categories.length, expectedGroceryCategoryCount, "Unexpected number of grocery top-level categories");

console.log(JSON.stringify({
  activities: activityKeys.size,
  groceryTopLevelCategories: grocery.categories.length,
  totalCategoryNodes: categoryCount,
  thirdLevelCategories: leafCount,
  referenceOnly: taxonomy.reference_only
}, null, 2));
