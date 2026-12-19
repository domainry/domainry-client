import { ipcService } from '../services/IPCService';

export async function confirmDialog(message: string): Promise<boolean> {
  const result = await ipcService.client.showDialog({
    type: 'warning',
    message,
    buttons: ['OK', 'Cancel'],
    cancelId: 1,
    defaultId: 0,
  });
  return result.response === 0;
}
