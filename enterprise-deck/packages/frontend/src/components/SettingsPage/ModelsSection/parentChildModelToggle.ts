interface ToggleChildModelWithParentOptions {
  parentEnabled: boolean;
  nextEnabled: boolean;
  enableParent: () => void | Promise<unknown>;
  toggleChild: (enabled: boolean) => void | Promise<unknown>;
}

export function isChildModelToggleDisabled(
  parentEnabled: boolean,
  childEnabled: boolean,
  unavailable = false,
): boolean {
  return unavailable || (!parentEnabled && childEnabled);
}

export async function toggleChildModelWithParent({
  parentEnabled,
  nextEnabled,
  enableParent,
  toggleChild,
}: ToggleChildModelWithParentOptions): Promise<void> {
  if (!parentEnabled && nextEnabled) {
    await enableParent();
  }
  await toggleChild(nextEnabled);
}
