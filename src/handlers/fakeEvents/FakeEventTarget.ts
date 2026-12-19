import type {
	FakeEventListenerOrEventListenerObject,
	FakeAddEventListenerOptions,
	FakeEventListenerOptions,
} from './FakeEventListener.js';
import { FakeEvent } from './FakeEvent.js';

interface FakeListenerEntry {
	callback: FakeEventListenerOrEventListenerObject;
	once: boolean;
}

export class FakeEventTarget implements EventTarget {
	private readonly listeners: Record<string, FakeListenerEntry[]> = {};

	addEventListener(
		type: string,
		callback: FakeEventListenerOrEventListenerObject | null,
		options?: FakeAddEventListenerOptions | boolean
	): void {
		if (!callback) {
			return;
		}

		this.listeners[type] = this.listeners[type] ?? [];

		this.listeners[type].push({
			callback,
			once: typeof options === 'object' && options.once === true,
		});
	}

	removeEventListener(
		type: string,
		callback: FakeEventListenerOrEventListenerObject | null,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		options?: boolean | FakeEventListenerOptions
	): void {
		if (!this.listeners[type]) {
			return;
		}

		if (!callback) {
			return;
		}

		this.listeners[type] = this.listeners[type].filter(
			listener => listener.callback !== callback
		);
	}

	dispatchEvent(event: FakeEvent): boolean {
		if (!event || typeof event.type !== 'string') {
			throw new Error('invalid event object');
		}

		const entries = this.listeners[event.type];

		if (!entries) {
			return true;
		}

		for (const listener of [...entries]) {
			try {
				if (typeof listener.callback === 'function') {
					listener.callback.call(this, event);
				} else {
					listener.callback.handleEvent(event);
				}
			} catch (error) {
				// Avoid that the error breaks the iteration.
				setTimeout(() => {
					throw error;
				}, 0);
			}

			if (listener.once) {
				this.removeEventListener(event.type, listener.callback);
			}
		}

		return !event.defaultPrevented;
	}
}
