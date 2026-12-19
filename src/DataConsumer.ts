import { Logger } from './Logger.js';
import { EnhancedEventEmitter } from './enhancedEvents.js';
import type { SctpStreamParameters } from './SctpParameters.js';
import type { AppData } from './types.js';

const logger = new Logger('DataConsumer');

export type DataConsumerOptions<DataConsumerAppData extends AppData = AppData> =
	{
		id: string;
		dataProducerId: string;
		sctpStreamParameters: SctpStreamParameters;
		label?: string;
		protocol?: string;
		appData?: DataConsumerAppData;
	};

export type DataConsumerObserver =
	EnhancedEventEmitter<DataConsumerObserverEvents>;

export type DataConsumerEvents = {
	transportclose: [];
	open: [];
	error: [Error];
	close: [];
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	message: [any];
	// Private events.
	'@close': [];
};

export type DataConsumerObserverEvents = {
	close: [];
};

export class DataConsumer<
	DataConsumerAppData extends AppData = AppData,
> extends EnhancedEventEmitter<DataConsumerEvents> {
	// Id.
	private readonly _id: string;
	// Associated DataProducer Id.
	private readonly _dataProducerId: string;
	// The underlying RTCDataChannel instance.
	private readonly _dataChannel: RTCDataChannel;
	// Closed flag.
	private _closed = false;
	// SCTP stream parameters.
	private readonly _sctpStreamParameters: SctpStreamParameters;
	// App custom data.
	private _appData: DataConsumerAppData;
	// Observer instance.
	protected readonly _observer: DataConsumerObserver =
		new EnhancedEventEmitter<DataConsumerObserverEvents>();

	constructor({
		id,
		dataProducerId,
		dataChannel,
		sctpStreamParameters,
		appData,
	}: {
		id: string;
		dataProducerId: string;
		dataChannel: RTCDataChannel;
		sctpStreamParameters: SctpStreamParameters;
		appData?: DataConsumerAppData;
	}) {
		super();

		logger.debug('constructor()');

		this._id = id;
		this._dataProducerId = dataProducerId;
		this._dataChannel = dataChannel;
		this._sctpStreamParameters = sctpStreamParameters;
		this._appData = appData ?? ({} as DataConsumerAppData);

		this.handleDataChannel();
	}

	/**
	 * DataConsumer id.
	 */
	get id(): string {
		return this._id;
	}

	/**
	 * Associated DataProducer id.
	 */
	get dataProducerId(): string {
		return this._dataProducerId;
	}

	/**
	 * Whether the DataConsumer is closed.
	 */
	get closed(): boolean {
		return this._closed;
	}

	/**
	 * SCTP stream parameters.
	 */
	get sctpStreamParameters(): SctpStreamParameters {
		return this._sctpStreamParameters;
	}

	/**
	 * DataChannel readyState.
	 */
	get readyState(): RTCDataChannelState {
		return this._dataChannel.readyState;
	}

	/**
	 * DataChannel label.
	 */
	get label(): string {
		return this._dataChannel.label;
	}

	/**
	 * DataChannel protocol.
	 */
	get protocol(): string {
		return this._dataChannel.protocol;
	}

	/**
	 * DataChannel binaryType.
	 */
	get binaryType(): BinaryType {
		return this._dataChannel.binaryType;
	}

	/**
	 * Set DataChannel binaryType.
	 */
	set binaryType(binaryType: BinaryType) {
		this._dataChannel.binaryType = binaryType;
	}

	/**
	 * App custom data.
	 */
	get appData(): DataConsumerAppData {
		return this._appData;
	}

	/**
	 * App custom data setter.
	 */
	set appData(appData: DataConsumerAppData) {
		this._appData = appData;
	}

	get observer(): DataConsumerObserver {
		return this._observer;
	}

	/**
	 * Closes the DataConsumer.
	 */
	override close(): void {
		if (this._closed) {
			return;
		}

		logger.debug('close()');

		this._closed = true;

		this._dataChannel.close();

		this.emit('@close');

		// Emit observer event.
		this._observer.safeEmit('close');

		// Invoke close() in EnhancedEventEmitter classes.
		super.close();
		this._observer.close();
	}

	/**
	 * Transport was closed.
	 */
	transportClosed(): void {
		if (this._closed) {
			return;
		}

		logger.debug('transportClosed()');

		this._closed = true;

		this._dataChannel.close();

		this.safeEmit('transportclose');

		// Emit observer event.
		this._observer.safeEmit('close');

		// Invoke close() in EnhancedEventEmitter classes.
		super.close();
		this._observer.close();
	}

	private handleDataChannel(): void {
		this._dataChannel.addEventListener('open', () => {
			if (this._closed) {
				return;
			}

			logger.debug('DataChannel "open" event');

			this.safeEmit('open');
		});

		this._dataChannel.addEventListener('error', event => {
			if (this._closed) {
				return;
			}

			const error: Error =
				event.error ?? new Error('unknown DataChannel error');

			if (event.error?.errorDetail === 'sctp-failure') {
				logger.error(
					'DataChannel SCTP error [sctpCauseCode:%s]: %s',
					event.error?.sctpCauseCode,
					event.error.message
				);
			} else {
				logger.error('DataChannel "error" event: %o', error);
			}

			this.safeEmit('error', error);
		});

		this._dataChannel.addEventListener('close', () => {
			if (this._closed) {
				return;
			}

			logger.debug('DataChannel "close" event');

			this._closed = true;

			this._dataChannel.close();

			this.emit('@close');
			this.safeEmit('close');

			// Emit observer event.
			this._observer.safeEmit('close');

			// Invoke close() in EnhancedEventEmitter classes.
			super.close();
			this._observer.close();
		});

		this._dataChannel.addEventListener('message', event => {
			if (this._closed) {
				return;
			}

			this.safeEmit('message', event.data);
		});
	}
}
