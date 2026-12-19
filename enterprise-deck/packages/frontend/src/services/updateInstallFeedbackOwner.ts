let updateNotificationInstallInProgress = false;
let pendingEndTimer: ReturnType<typeof setTimeout> | null = null;

export function beginUpdateNotificationInstall() {
  if (pendingEndTimer) {
    clearTimeout(pendingEndTimer);
    pendingEndTimer = null;
  }
  updateNotificationInstallInProgress = true;
}

export function endUpdateNotificationInstall() {
  if (pendingEndTimer) {
    clearTimeout(pendingEndTimer);
    pendingEndTimer = null;
  }
  updateNotificationInstallInProgress = false;
}

export function endUpdateNotificationInstallAfterEvent() {
  if (pendingEndTimer) {
    clearTimeout(pendingEndTimer);
  }
  pendingEndTimer = setTimeout(() => {
    pendingEndTimer = null;
    updateNotificationInstallInProgress = false;
  }, 0);
}

export function isUpdateNotificationInstallInProgress() {
  return updateNotificationInstallInProgress;
}