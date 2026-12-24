import { EventEmitter } from 'node:events';

export const inboxEvents = new EventEmitter();
inboxEvents.setMaxListeners(100);

export const qrEvents = new EventEmitter();
qrEvents.setMaxListeners(100);
