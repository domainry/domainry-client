import {
  ConversationMessageMetadata,
  QueuedMessage,
  UserAttachImage,
  UserMessageBody,
} from '@verdent/shared';
import type { AttachedImage } from '@verdent/app-shared-ui';
import debug from 'debug';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import type { SessionTransport } from './modelTransport';

const log = debug('verdent:message-queue-model');

export class MessageQueueModel {
  private _messages: QueuedMessage[] = [];
  private sessionId: string;
  private loaded = false;

  static convertToAttachedImages(images: UserAttachImage[], messageId: string): AttachedImage[] {
    return images.map((img, index) => {
      let file: File | undefined;
      if (img.data) {
        const uint8Array = new Uint8Array(img.data);
        file = new File([uint8Array as BlobPart], img.name, { type: img.type });
      }
      return {
        id: `queue-${messageId}-${index}`,
        name: img.name,
        urlPath: img.urlPath,
        file,
        size: img.size,
        type: img.type,
      };
    });
  }

  constructor(
    sessionId: string,
    private readonly transport: Pick<SessionTransport, 'messageQueue'>,
  ) {
    this.sessionId = sessionId;
    makeAutoObservable<this, '_messages' | 'transport'>(this, {
      _messages: observable.ref,
      transport: false,
    });
  }

  get messages(): QueuedMessage[] {
    return this._messages ?? [];
  }

  get count() {
    return this.messages.length;
  }

  get pendingCount() {
    return this.messages.filter(m => m.status === 'pending').length;
  }

  get isEditing() {
    return this.messages.some(m => m.status === 'editing');
  }

  setMessages(messages: QueuedMessage[]) {
    this._messages = messages;
  }

  async load() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const queue = await this.transport.messageQueue.get(this.sessionId);
      runInAction(() => {
        this._messages = queue;
      });
    } catch (error) {
      this.loaded = false;
      log('Failed to load queue:', error);
    }
  }

  private async convertImages(images: AttachedImage[]): Promise<UserAttachImage[]> {
    const filteredImages = images.filter(image => image.file || image.urlPath);
    return Promise.all(
      filteredImages.map(async image => {
        const arrayBuffer =
          !image.urlPath && image.file ? await image.file.arrayBuffer() : undefined;
        return {
          urlPath: image.urlPath,
          size: image.size,
          type: image.type,
          data: arrayBuffer ? new Uint8Array(arrayBuffer) : undefined,
          name: image.name,
        };
      }),
    );
  }

  async add(
    message: UserMessageBody,
    images: AttachedImage[],
    metadata?: ConversationMessageMetadata | null,
  ) {
    try {
      const convertedImages = await this.convertImages(images);
      const queuedMessage = await this.transport.messageQueue.add(
        this.sessionId,
        message,
        convertedImages,
        metadata,
      );
      return queuedMessage;
    } catch (error) {
      log('Failed to add to queue:', error);
      throw error;
    }
  }

  async remove(messageId: string) {
    try {
      await this.transport.messageQueue.remove(this.sessionId, messageId);
    } catch (error) {
      log('Failed to remove from queue:', error);
    }
  }

  async update(
    messageId: string,
    message: UserMessageBody,
    images: UserAttachImage[],
    metadata?: ConversationMessageMetadata | null,
  ) {
    try {
      await this.transport.messageQueue.update(
        this.sessionId,
        messageId,
        message,
        images,
        metadata,
      );
    } catch (error) {
      log('Failed to update queue item:', error);
      throw error;
    }
  }

  async updateWithAttachedImages(
    messageId: string,
    message: UserMessageBody,
    images: AttachedImage[],
    metadata?: ConversationMessageMetadata | null,
  ) {
    try {
      const convertedImages = await this.convertImages(images);
      await this.transport.messageQueue.update(
        this.sessionId,
        messageId,
        message,
        convertedImages,
        metadata,
      );
    } catch (error) {
      log('Failed to update queue item:', error);
      throw error;
    }
  }

  async clear() {
    try {
      await this.transport.messageQueue.clear(this.sessionId);
    } catch (error) {
      log('Failed to clear queue:', error);
    }
  }

  async setEditing(messageId: string) {
    try {
      await this.transport.messageQueue.setEditing(this.sessionId, messageId);
    } catch (error) {
      log('Failed to set editing status:', error);
    }
  }

  async clearEditing(messageId: string) {
    try {
      await this.transport.messageQueue.clearEditing(this.sessionId, messageId);
    } catch (error) {
      log('Failed to clear editing status:', error);
    }
  }

  async resume() {
    try {
      await this.transport.messageQueue.resume(this.sessionId);
    } catch (error) {
      log('Failed to resume queue:', error);
    }
  }

  async reorder(messageId: string, newIndex: number) {
    try {
      await this.transport.messageQueue.reorder(this.sessionId, messageId, newIndex);
    } catch (error) {
      log('Failed to reorder queue item:', error);
    }
  }
}
