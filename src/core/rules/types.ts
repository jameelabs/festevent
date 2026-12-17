export type RuleResult = {
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  metadata?: Record<string, unknown>;
};

export type RuleContext = {
  participant: any; // We'll refine these types once the API interface is finalized
  item: any;
  existingRegistrations: any[];
  festivalConfig: any; // festival configurations like registration dates, active items, limits, etc.
  festivalCategories?: Array<{
    code?: string | null;
    is_general?: unknown;
    eligible_category_codes?: unknown;
  }>;
};

export interface RegistrationRule {
  id: string;
  description: string;
  evaluate(context: RuleContext): RuleResult | null; // Returns null if rule passes
}
