import { createContext, useContext } from "react";

export type ReferenceItemTemplate = {
  key: string;
  activity_key: string;
  category_key: string;
  name_ar: string;
  unit_group: string;
  activity_name: string;
  category_path: string[];
};

type ReferenceItemContextValue = {
  referenceItem: ReferenceItemTemplate | null;
  useReferenceItem: (template: ReferenceItemTemplate) => void;
  clearReferenceItem: () => void;
};

export const ReferenceItemContext = createContext<ReferenceItemContextValue | null>(null);

export function useReferenceItemContext(): ReferenceItemContextValue {
  const context = useContext(ReferenceItemContext);
  if (!context) throw new Error("ReferenceItemContext provider is required.");
  return context;
}
