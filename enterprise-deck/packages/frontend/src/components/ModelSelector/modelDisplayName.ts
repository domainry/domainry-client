export const ECO_MODEL_SUFFIX = '(Eco)';
export const FREE_MODEL_SUFFIX = '(Free)';

const buildModelSuffix = (
  isEcoModel?: boolean,
  providerLabel?: string,
  isLimitFree?: boolean,
  options?: { plainProvider?: boolean },
): string => {
  const suffixes = [];

  if (isEcoModel) {
    suffixes.push(ECO_MODEL_SUFFIX);
  }

  if (isLimitFree) {
    suffixes.push(FREE_MODEL_SUFFIX);
  }

  if (providerLabel) {
    suffixes.push(options?.plainProvider ? providerLabel : `(${providerLabel})`);
  }

  return suffixes.length > 0 ? ` ${suffixes.join(' ')}` : '';
};

export const formatModelDisplayName = (
  label: string,
  isEcoModel?: boolean,
  providerLabel?: string,
  isLimitFree?: boolean,
): string => {
  const suffix = buildModelSuffix(isEcoModel, providerLabel, isLimitFree);
  return `${label}${suffix}`;
};

export const getModelDisplayNameParts = (
  label: string,
  isEcoModel?: boolean,
  providerLabel?: string,
  isLimitFree?: boolean,
  options?: { plainProvider?: boolean },
): { label: string; suffix: string } => {
  return {
    label,
    suffix: buildModelSuffix(isEcoModel, providerLabel, isLimitFree, options),
  };
};

/** Format CLI badge: "OpenRouter" → "OpenRouter-CLI" */
export const formatCliBadge = (cliAgentDisplayName: string | undefined): string | undefined =>
  cliAgentDisplayName ? `${cliAgentDisplayName}-CLI` : undefined;
