import { scoringRuleRepository } from '../../lib/repositories/scoringRuleRepository';

export interface ScoringCriterion {
  name: string;
  marks: number;
}

export type ScoringEntryMode = 'criteria' | 'total_only';

export interface ItemRule {
  id?: string;
  event_name: string;
  event_name_ml?: string;
  total_marks: number;
  time_limit?: string;
  guidelines?: string;
  criteria: ScoringCriterion[];
  is_default?: boolean;
  entry_mode: ScoringEntryMode;
}

// Keep the same 100-mark fallback available even when a project has not seeded
// the global DEFAULT_* rows yet. These are runtime fallbacks only; explicit
// tenant/global rules returned by the database still take precedence.
const FALLBACK_PERFORMANCE_RULE: ItemRule = {
  event_name: 'DEFAULT_PERFORMANCE',
  total_marks: 100,
  is_default: true,
  entry_mode: 'total_only',
  criteria: [],
};

const FALLBACK_CREATIVE_RULE: ItemRule = {
  event_name: 'DEFAULT_CREATIVE',
  total_marks: 100,
  is_default: true,
  entry_mode: 'total_only',
  criteria: [],
};

export const getScoringRulesForItem = async (
  itemNameEn: string, 
  itemNameMl?: string, 
  itemType: 'stage' | 'offstage' = 'stage',
  tenantId?: string,
  scheduleId?: string,
  judgeToken?: string,
): Promise<ItemRule> => {
  
  // Fetch rules from database
  // Criteria entry is a tenant opt-in. Missing settings fail closed to the
  // legacy single-total workflow for old tenants and newly provisioned rows.
  if (tenantId && scheduleId) {
    let pinnedMode: ScoringEntryMode | null = null;
    if (scheduleId) {
      const { data, error } = await scoringRuleRepository.getScheduleScoringMode(scheduleId, tenantId, judgeToken);
      if (error) throw new Error(error.message);
      if (data === 'criteria' || data === 'total_only') pinnedMode = data;
    }
    const { data: criteriaEnabled, error: settingsError } = await scoringRuleRepository.getCriteriaScoringEnabled(tenantId, scheduleId, judgeToken);
    if (settingsError) throw new Error(settingsError.message);
    if (pinnedMode === 'total_only' || (pinnedMode === null && criteriaEnabled !== true)) {
      return {
        ...(itemType === 'offstage' ? FALLBACK_CREATIVE_RULE : FALLBACK_PERFORMANCE_RULE),
        total_marks: 100,
        entry_mode: 'total_only',
        criteria: [],
      };
    }
  }
  const { data: dbRules, error } = await scoringRuleRepository.listRules<any>(tenantId);
  if (error) throw new Error(error.message);
  const rulesList = (dbRules || []) as any[];

  const parseCriteriaFromRule = (rule: any): ScoringCriterion[] => {
    if (Array.isArray(rule?.scoring_criteria) && rule.scoring_criteria.length > 0) {
      return [...rule.scoring_criteria]
        .sort((a: any, b: any) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
        .map((c: any) => ({
          name: String(c.name || c.label || 'Criterion'),
          marks: Number(c.marks ?? c.max_score ?? c.max ?? 0),
        }));
    }
    let rawCriteria: any[] = [];
    if (Array.isArray(rule?.criteria_json)) {
      rawCriteria = rule.criteria_json;
    } else if (typeof rule?.criteria_json === 'string' && rule.criteria_json.trim()) {
      try {
        const parsed = JSON.parse(rule.criteria_json);
        if (Array.isArray(parsed)) rawCriteria = parsed;
      } catch {
        rawCriteria = [];
      }
    }
    return rawCriteria.map((c: any) => ({
      name: String(c?.label || c?.name || c?.key || 'Criterion'),
      marks: Number(c?.max ?? c?.marks ?? c?.max_score ?? 0),
    }));
  };

  // Convert DB criteria back to the ScoringCriterion format
  const formatDbRule = (rule: any): ItemRule => ({
    id: rule.id,
    event_name: String(
      rule.event_name ||
        (rule.is_default
          ? rule.item_type === 'offstage' || rule.item_type === 'off_stage'
            ? 'DEFAULT_CREATIVE'
            : 'DEFAULT_PERFORMANCE'
          : rule.item_type || 'DEFAULT_PERFORMANCE'),
    ),
    event_name_ml: rule.event_name_ml,
    total_marks: Number(rule.total_marks ?? rule.max_mark ?? 100),
    time_limit: rule.time_limit,
    guidelines: rule.guidelines,
    is_default: Boolean(rule.is_default),
    entry_mode: rule.entry_mode === 'total_only' ? 'total_only' : 'criteria',
    criteria: parseCriteriaFromRule(rule),
  });

  const GENERIC_PERFORMANCE_RULE = rulesList.find(
    (r) => r.event_name === 'DEFAULT_PERFORMANCE' || (Boolean(r.is_default) && (!r.item_type || r.item_type === 'stage')),
  );
  const GENERIC_CREATIVE_RULE = rulesList.find(
    (r) => r.event_name === 'DEFAULT_CREATIVE' || (Boolean(r.is_default) && (r.item_type === 'offstage' || r.item_type === 'off_stage')),
  );

  const configuredRule = (rule: any): ItemRule => {
    if (!rule) throw new Error('Configure a scoring rule and maximum marks for this item first.');
    const formatted = formatDbRule(rule);
    if (!Number.isFinite(formatted.total_marks) || formatted.total_marks <= 0) throw new Error('The scoring rule needs a valid maximum mark.');
    return formatted;
  };

  const defaultRuleForItem = (): ItemRule => {
    const databaseRule = itemType === 'offstage' ? GENERIC_CREATIVE_RULE : GENERIC_PERFORMANCE_RULE;
    if (databaseRule) {
      const configuredDefault = configuredRule(databaseRule);
      if (configuredDefault.entry_mode === 'criteria' && configuredDefault.criteria.length > 0) {
        return configuredDefault;
      }
      return { ...configuredDefault, total_marks: 100, entry_mode: 'total_only', criteria: [] };
    }

    const fallback = itemType === 'offstage' ? FALLBACK_CREATIVE_RULE : FALLBACK_PERFORMANCE_RULE;
    return { ...fallback };
  };

  if (!itemNameEn && !itemNameMl) return defaultRuleForItem();

  const normalizedSearchEn = (itemNameEn || '').toLowerCase().trim();
  const normalizedSearchMl = (itemNameMl || '').toLowerCase().trim();
  
  // 1. Try exact match (Prioritize tenant custom rules if any, but since listRules fetches both, we just search)
  // We should prefer tenant-specific rules over default rules if they both exist.
  // The query returns both. If multiple, sort so tenant_id != null comes first.
  const sortedRules = [...rulesList].sort((a, b) => {
    if (a.tenant_id && !b.tenant_id) return -1;
    if (!a.tenant_id && b.tenant_id) return 1;
    return 0;
  });

  let matchedRule = sortedRules.find((rule) => {
    const ruleNameEn = (rule.event_name || '').toLowerCase().trim();
    const ruleNameMl = (rule.event_name_ml || '').toLowerCase().trim();
    return (
      (scheduleId ? !['DEFAULT_PERFORMANCE', 'DEFAULT_CREATIVE'].includes(ruleNameEn.toUpperCase()) : !rule.is_default) &&
      ((ruleNameEn && ruleNameEn === normalizedSearchEn) || (ruleNameMl && ruleNameMl === normalizedSearchMl))
    );
  });

  // 2. Try partial match
  if (!matchedRule) {
    matchedRule = sortedRules.find((rule) => {
      const ruleNameEn = (rule.event_name || '').toLowerCase().trim();
      const ruleNameMl = (rule.event_name_ml || '').toLowerCase().trim();
      return (
        (scheduleId ? !['DEFAULT_PERFORMANCE', 'DEFAULT_CREATIVE'].includes(ruleNameEn.toUpperCase()) : !rule.is_default) &&
        ((normalizedSearchEn && ruleNameEn && normalizedSearchEn.includes(ruleNameEn)) ||
          (normalizedSearchMl && ruleNameMl && normalizedSearchMl.includes(ruleNameMl)))
      );
    });
  }

  if (matchedRule) {
    return configuredRule(matchedRule);
  }

  return defaultRuleForItem();
};

export const getCriterionKey = (name: string) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '');

export const formatCriteriaForUI = (criteria: ScoringCriterion[]) => {
  return criteria.map(c => ({
    key: getCriterionKey(c.name),
    label: c.name,
    max: c.marks
  }));
};
