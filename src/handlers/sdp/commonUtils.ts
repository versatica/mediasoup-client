import * as sdpTransform from 'sdp-transform';
import type * as SdpTransform from 'sdp-transform';
import type {
	DtlsParameters,
	DtlsRole,
	FingerprintAlgorithm,
} from '../../Transport.js';
import type {
	RtpCapabilities,
	RtpCodecCapability,
	RtpHeaderExtension,
	RtpHeaderExtensionUri,
	RtpParameters,
	RtcpFeedback,
} from '../../RtpParameters.js';

/**
 * This function extracs RTP capabilities from the given SDP.
 *
 * BUNDLE is assumed so, as per spec, all media sections in the SDP must share
 * same ids for codecs and RTP extensions.
 */
export function extractRtpCapabilities({
	sdpObject,
}: {
	sdpObject: SdpTransform.SessionDescription;
}): RtpCapabilities {
	// Map of RtpCodecParameters indexed by payload type.
	const codecsMap: Map<number, RtpCodecCapability> = new Map();
	// Map of RtpHeaderExtensions indexed by kind and preferred id.
	//
	// NOTE: It must be indexed by kind and id rather than just by id. Since all
	// m= sections are bundled, the browser gives the same id to a given extension
	// in every m= section that supports it, so indexing just by id would collapse
	// the audio and the video entry of such an extension into a single one with
	// the kind of the last processed m= section, making the extension vanish for
	// the other kind.
	const headerExtensionMap: Map<string, RtpHeaderExtension> = new Map();

	for (const m of sdpObject.media) {
		const kind = m.type;

		switch (kind) {
			case 'audio':
			case 'video': {
				break;
			}

			default: {
				continue;
			}
		}

		// Get codecs.
		for (const rtp of m.rtp) {
			const codec: RtpCodecCapability = {
				kind: kind,
				mimeType: `${kind}/${rtp.codec}`,
				preferredPayloadType: rtp.payload,
				clockRate: rtp.rate!,
				channels: rtp.encoding,
				parameters: {},
				rtcpFeedback: [],
			};

			codecsMap.set(codec.preferredPayloadType, codec);
		}

		// Get codec parameters.
		for (const fmtp of m.fmtp ?? []) {
			const parameters = sdpTransform.parseParams(fmtp.config);
			const codec = codecsMap.get(fmtp.payload);

			if (!codec) {
				continue;
			}

			// Specials cases to convert parameter value to string.
			if (parameters?.hasOwnProperty('profile-level-id')) {
				parameters['profile-level-id'] = String(parameters['profile-level-id']);
			}

			codec.parameters = parameters;
		}

		// Get RTCP feedback for each codec.
		for (const fb of m.rtcpFb ?? []) {
			const feedback: RtcpFeedback = {
				type: fb.type,
				parameter: fb.subtype,
			};

			if (!feedback.parameter) {
				delete feedback.parameter;
			}

			// rtcp-fb payload is not '*', so just apply it to its corresponding
			// codec.
			if (fb.payload !== '*') {
				const codec = codecsMap.get(Number(fb.payload));

				if (!codec) {
					continue;
				}

				codec.rtcpFeedback!.push(feedback);
			}
			// If rtcp-fb payload is '*' it must be applied to all codecs with same
			// kind (with some exceptions such as RTX codec).
			else {
				for (const codec of codecsMap.values()) {
					if (codec.kind === kind && !/.+\/rtx$/i.test(codec.mimeType)) {
						codec.rtcpFeedback!.push(feedback);
					}
				}
			}
		}

		// Get RTP header extensions.
		for (const ext of m.ext ?? []) {
			// Ignore encrypted extensions (not yet supported in mediasoup).
			if (ext['encrypt-uri']) {
				continue;
			}

			const headerExtension: RtpHeaderExtension = {
				kind: kind,
				uri: ext.uri as RtpHeaderExtensionUri,
				preferredId: ext.value,
			};

			headerExtensionMap.set(
				`${kind}:${headerExtension.preferredId}`,
				headerExtension
			);
		}
	}

	const rtpCapabilities: RtpCapabilities = {
		codecs: Array.from(codecsMap.values()),
		headerExtensions: Array.from(headerExtensionMap.values()),
	};

	return rtpCapabilities;
}

export function extractDtlsParameters({
	sdpObject,
}: {
	sdpObject: SdpTransform.SessionDescription;
}): DtlsParameters {
	let setup = sdpObject.setup;
	let fingerprint = sdpObject.fingerprint;

	if (!setup || !fingerprint) {
		const mediaObject = (sdpObject.media ?? []).find(
			(m: { port: number }) => m.port !== 0
		);

		if (mediaObject) {
			setup = setup ?? mediaObject.setup;
			fingerprint = fingerprint ?? mediaObject.fingerprint;
		}
	}

	if (!setup) {
		throw new Error('no a=setup found at SDP session or media level');
	} else if (!fingerprint) {
		throw new Error('no a=fingerprint found at SDP session or media level');
	}

	let role: DtlsRole | undefined;

	switch (setup) {
		case 'active': {
			role = 'client';

			break;
		}

		case 'passive': {
			role = 'server';

			break;
		}

		case 'actpass': {
			role = 'auto';

			break;
		}
	}

	const dtlsParameters: DtlsParameters = {
		role,
		fingerprints: [
			{
				algorithm: fingerprint.type as FingerprintAlgorithm,
				value: fingerprint.hash,
			},
		],
	};

	return dtlsParameters;
}

export function getCname({
	offerMediaObject,
}: {
	offerMediaObject: SdpTransform.MediaDescription;
}): string {
	const ssrcCnameLine = (offerMediaObject.ssrcs ?? []).find(
		(line: { attribute: string }) => line.attribute === 'cname'
	);

	if (!ssrcCnameLine) {
		return '';
	}

	return ssrcCnameLine.value!;
}

/**
 * Apply codec parameters in the given SDP m= section answer based on the
 * given RTP parameters of an offer.
 */
export function applyCodecParameters({
	offerRtpParameters,
	answerMediaObject,
}: {
	offerRtpParameters: RtpParameters;
	answerMediaObject: SdpTransform.MediaDescription;
}): void {
	for (const codec of offerRtpParameters.codecs) {
		const mimeType = codec.mimeType.toLowerCase();

		// Avoid parsing codec parameters for unhandled codecs.
		if (mimeType !== 'audio/opus') {
			continue;
		}

		const rtp = (answerMediaObject.rtp ?? []).find(
			(r: { payload: number }) => r.payload === codec.payloadType
		);

		if (!rtp) {
			continue;
		}

		// Just in case.
		answerMediaObject.fmtp = answerMediaObject.fmtp ?? [];

		let fmtp = answerMediaObject.fmtp.find(
			(f: { payload: number }) => f.payload === codec.payloadType
		);

		if (!fmtp) {
			fmtp = { payload: codec.payloadType, config: '' };
		}

		const parameters = sdpTransform.parseParams(fmtp.config);

		switch (mimeType) {
			case 'audio/opus': {
				const spropStereo = codec.parameters?.['sprop-stereo'];

				if (spropStereo !== undefined) {
					parameters['stereo'] = Number(spropStereo) ? 1 : 0;
				}

				break;
			}
		}

		// Write the codec fmtp.config back.
		fmtp.config = '';

		for (const key of Object.keys(parameters)) {
			if (fmtp.config) {
				fmtp.config += ';';
			}

			fmtp.config += `${key}=${parameters[key]}`;
		}

		// Add the new fmtp only if it has content, since an a=fmtp line without
		// parameters is not valid SDP.
		if (fmtp.config && !answerMediaObject.fmtp.includes(fmtp)) {
			answerMediaObject.fmtp.push(fmtp);
		}
	}
}
