/** Native messages can contain authenticated stream URLs. Expose the error
 * identity/status and known startup stage, never the native free-text message. */
const SPECIFIC_SYMBOLIC_ERROR =
  /\b(?:PLAYER_ERROR_[A-Z0-9_]+|AVPLAY_ERROR_[A-Z0-9_]+|MEDIA_ERR_[A-Z0-9_]+|FINITE_FORMAT_UNSUPPORTED|CONNECTION_FAILED|NOT_SUPPORTED_[A-Z0-9_]+|NOT_SUPPORTED|INVALID_URI|INVALID_PARAMETER|INVALID_OPERATION|INVALID_STATE|NO_SUCH_FILE|SEEK_UNSUPPORTED|SEEK_FAILED|TIMEOUT|STALLED|TV_ONLY|STREAM_ENDED)\b/g;

const GENERIC_ERROR_NAMES = /^(?:Error|UnknownError|WebAPIError|Exception)$/i;
const VAGUE_SYMBOLIC = /^(?:PLAYER_ERROR_NONE|PLAYER_ERROR_UNKNOWN)$/i;

export function playbackFailureCode(raw: string): string {
  const status = raw.match(/\bhttp\s+([1-5][0-9]{2})\b/i)?.[1];
  const scrubbed = raw
    .replace(/\b(?:https?|rtsp|file):\/\/\S+/gi, " ")
    .replace(/\bhttp\s+[1-5][0-9]{2}\b/gi, " ");

  const symbolicMatches = scrubbed.match(SPECIFIC_SYMBOLIC_ERROR) ?? [];
  let identity =
    symbolicMatches.find((token) => !VAGUE_SYMBOLIC.test(token)) ?? symbolicMatches[0];

  if (!identity) {
    const namedMatches = scrubbed.match(/\b[A-Za-z][A-Za-z0-9]*(?:Error|Exception)\b/g) ?? [];
    identity = namedMatches.find((name) => !GENERIC_ERROR_NAMES.test(name)) ?? namedMatches[0];
  }

  const numericCode = scrubbed.match(/(?:^|[\s:(])(-?\d{1,6})(?=$|[\s),])/)?.[1];

  if (!identity || (GENERIC_ERROR_NAMES.test(identity) && numericCode)) {
    if (numericCode && identity && GENERIC_ERROR_NAMES.test(identity)) {
      identity = `${identity} (${numericCode})`;
    } else if (numericCode) {
      identity = `NATIVE_ERROR_${numericCode}`;
    } else if (!identity) {
      identity = "UNKNOWN_NATIVE_ERROR";
    }
  }

  return `${identity}${status ? ` (http ${status})` : ""}`;
}
