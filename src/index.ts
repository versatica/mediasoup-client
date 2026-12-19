import debug from 'debug';

/**
 * Expose all types.
 */
export * as types from './types.js';

/**
 * Expose mediasoup-client version.
 */
export const version = '__MEDIASOUP_CLIENT_VERSION__';

/**
 * Expose Device class and device detector helpers.
 */
export { Device, detectDevice, detectDeviceAsync } from './Device.js';

/**
 * Expose parseScalabilityMode() function.
 */
export { parse as parseScalabilityMode } from './scalabilityModes.js';

/**
 * Expose all ORTC functions.
 */
export * as ortc from './ortc.js';

/**
 * Expose enhanced events.
 */
export * as enhancedEvents from './enhancedEvents.js';

/**
 * Expose FakeHandler.
 */
export { FakeHandler } from './handlers/FakeHandler.js';

/**
 * Expose fakeParameters utils.
 */
export * as testFakeParameters from './fakeParameters.js';

/**
 * Expose the debug module.
 */
export { debug };
