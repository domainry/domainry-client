import { useEffect } from 'react';

export interface ChatboxDataBinding<Controller> {
  bindChatboxController(controller: Controller): void;
  unbindChatboxController(controller: Controller): void;
}

export interface ChatboxLifecycleController<Data> {
  chatboxData: Data;
  getSendSnapshot?: unknown;
  modeLocked: boolean;
  managerMode: boolean;
  externalSendDisabled?: boolean;
}

interface UseChatboxControllerLifecycleOptions<Controller extends ChatboxLifecycleController<Data>, Data extends ChatboxDataBinding<Controller>> {
  controller: Controller;
  chatboxData: Data;
  getSendSnapshot?: unknown;
  modeLocked?: boolean;
  managerMode?: boolean;
  sendDisabled?: boolean;
}

export function useChatboxControllerLifecycle<
  Controller extends ChatboxLifecycleController<Data>,
  Data extends ChatboxDataBinding<Controller>,
>({
  controller,
  chatboxData,
  getSendSnapshot,
  modeLocked = false,
  managerMode = false,
  sendDisabled,
}: UseChatboxControllerLifecycleOptions<Controller, Data>) {
  useEffect(() => {
    controller.getSendSnapshot = getSendSnapshot;
  }, [controller, getSendSnapshot]);

  useEffect(() => {
    controller.modeLocked = modeLocked;
  }, [controller, modeLocked]);

  useEffect(() => {
    controller.managerMode = managerMode;
  }, [controller, managerMode]);

  useEffect(() => {
    if (sendDisabled === undefined) return;
    controller.externalSendDisabled = sendDisabled;
  }, [controller, sendDisabled]);

  useEffect(() => {
    chatboxData.bindChatboxController(controller);
    return () => {
      chatboxData.unbindChatboxController(controller);
    };
  }, [chatboxData, controller]);
}
