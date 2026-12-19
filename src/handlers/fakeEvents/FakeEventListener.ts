import { FakeEvent } from './FakeEvent.js';

export type FakeEventListenerOrEventListenerObject =
	FakeEventListener | FakeEventListenerObject;

export type FakeEventListener = (evt: FakeEvent) => void;

export interface FakeEventListenerObject {
	handleEvent(object: FakeEvent): void;
}

export interface FakeAddEventListenerOptions {
	capture?: boolean;
	once?: boolean;
	passive?: boolean;
	signal?: AbortSignal;
}

export interface FakeEventListenerOptions {
	capture?: boolean;
}
