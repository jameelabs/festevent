/** Action colours are separate from navigation, charts and lifecycle colours. */
export const legacyButtonColors = {
  buttonPrimary: '#0073EA', buttonHover: '#0060B9', buttonForeground: '#FFFFFF',
  buttonSoft: '#E5F1FD', buttonBorder: '#D0D4E4', buttonText: '#0073EA',
};

export function resolveButtonColors(colors: { primary: string; primaryHover: string; primarySoft: string; onPrimary: string; primaryText?: string }, _reference = false) {
  return {
    buttonPrimary: colors.primary, buttonHover: colors.primaryHover, buttonForeground: colors.onPrimary,
    buttonSoft: colors.primarySoft, buttonBorder: colors.primary, buttonText: colors.primaryText ?? colors.primary,
  };
}

export function buttonVariables(colors: typeof legacyButtonColors) {
  return Object.fromEntries(Object.entries(colors).flatMap(([key, value]) => {
    const name = `--core-${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;
    return [[name, value], [`${name}-rgb`, value.slice(1).match(/../g)!.map(part => parseInt(part, 16)).join(' ')]];
  }));
}
