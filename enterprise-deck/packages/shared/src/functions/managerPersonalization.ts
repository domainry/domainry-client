export const MANAGER_PERSONALIZATION_TEXT_LIMITS = {
  roleName: 30,
  description: 1000,
  nickname: 30,
  background: 100,
} as const;

export type ManagerPersonalizationLimitedField =
  keyof typeof MANAGER_PERSONALIZATION_TEXT_LIMITS;

export interface ManagerPersonalizationTextLengthError {
  field: ManagerPersonalizationLimitedField;
  maxLength: number;
  actualLength: number;
}

export function findManagerPersonalizationTextLengthError(
  values: Partial<Record<ManagerPersonalizationLimitedField, string>>,
): ManagerPersonalizationTextLengthError | undefined {
  const fields = Object.keys(
    MANAGER_PERSONALIZATION_TEXT_LIMITS,
  ) as ManagerPersonalizationLimitedField[];

  for (const field of fields) {
    const value = values[field];
    const maxLength = MANAGER_PERSONALIZATION_TEXT_LIMITS[field];
    if (value !== undefined && value.length > maxLength) {
      return { field, maxLength, actualLength: value.length };
    }
  }

  return undefined;
}
