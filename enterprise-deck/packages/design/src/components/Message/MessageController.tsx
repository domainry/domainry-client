import React from 'react';
import { MessageType } from './MessageItem';

type MessageHandler = (message: MessageData) => void;
type MessageCloseHandler = (id: string) => void;

export interface MessageData {
  id: string;
  key?: string;
  type: MessageType;
  content: React.ReactNode;
  duration?: number;
}

class MessageController {
  private listeners: MessageHandler[] = [];
  private closeListeners: MessageCloseHandler[] = [];
  private static instance: MessageController;

  private constructor() {}

  public static getInstance(): MessageController {
    if (!MessageController.instance) {
      MessageController.instance = new MessageController();
    }
    return MessageController.instance;
  }

  public subscribe(handler: MessageHandler): () => void {
    this.listeners.push(handler);
    return () => {
      this.listeners = this.listeners.filter(h => h !== handler);
    };
  }

  public subscribeClose(handler: MessageCloseHandler): () => void {
    this.closeListeners.push(handler);
    return () => {
      this.closeListeners = this.closeListeners.filter(listener => listener !== handler);
    };
  }

  public close(id: string): void {
    this.closeListeners.forEach(handler => handler(id));
  }

  private notify(data: MessageData) {
    this.listeners.forEach(handler => handler(data));
  }

  private show(
    type: MessageType,
    content: React.ReactNode,
    duration = 3000,
    key?: string,
  ): string {
    const id = Math.random().toString(36).substring(7);
    this.notify({ id, key, type, content, duration });
    return id;
  }

  public success(content: React.ReactNode, duration?: number, key?: string): string {
    return this.show('success', content, duration, key);
  }

  public error(content: React.ReactNode, duration?: number, key?: string): string {
    return this.show('error', content, duration, key);
  }

  public warning(content: React.ReactNode, duration?: number, key?: string): string {
    return this.show('warning', content, duration, key);
  }

  public info(content: React.ReactNode, duration?: number, key?: string): string {
    return this.show('info', content, duration, key);
  }
}

export const Message = MessageController.getInstance();
