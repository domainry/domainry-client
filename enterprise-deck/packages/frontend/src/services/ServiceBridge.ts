import { ipcEvent, ipcService, streamService } from './IPCService';
export async function getIpcService() { return ipcService; }
export async function getIpcEvent() { return ipcEvent; }
export async function getStreamService() { return streamService; }
