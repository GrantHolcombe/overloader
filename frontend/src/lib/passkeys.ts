// Passkeys (WebAuthn) with the browser's own API, no library. The API sends options as JSON with
// base64url strings (py_webauthn's options_to_json) and takes the browser's credential back the
// same way. Newer browsers convert both ways themselves (parseCreationOptionsFromJSON, toJSON);
// the helpers below do it for the rest (iOS before 17.4 among them).
//
// Signing in: the email field asks the browser for a passkey in the keyboard's suggestions
// (conditional mediation), and the "Sign in with a passkey" button asks with a dialog. Adding one
// needs an email-code sign-in first: Home offers it once afterwards, and Settings always can.

import { api, ApiError, type Passkey } from "./api";
import { signIn } from "./session";

export type JsonOptions = Record<string, unknown> & { challenge: string };

interface Descriptor {
  id: string;
  type: string;
  transports?: string[];
}

type PkcStatic = typeof PublicKeyCredential & {
  parseCreationOptionsFromJSON?: (json: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (json: unknown) => PublicKeyCredentialRequestOptions;
  isConditionalMediationAvailable?: () => Promise<boolean>;
  signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void>;
};

const pkc = (): PkcStatic | undefined =>
  typeof window !== "undefined" && "PublicKeyCredential" in window
    ? (window.PublicKeyCredential as PkcStatic)
    : undefined;

export function toBase64url(data: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64url(text: string): ArrayBuffer {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

const descriptors = (list: unknown): PublicKeyCredentialDescriptor[] =>
  ((list as Descriptor[] | undefined) ?? []).map((d) => ({
    ...d,
    type: "public-key",
    id: fromBase64url(d.id),
    transports: d.transports as AuthenticatorTransport[] | undefined,
  }));

/** The API's registration options as the browser wants them. */
export function creationOptions(json: JsonOptions): PublicKeyCredentialCreationOptions {
  const native = pkc()?.parseCreationOptionsFromJSON;
  if (native) return native(json);
  const user = json.user as { id: string; name: string; displayName: string };
  return {
    ...(json as unknown as PublicKeyCredentialCreationOptions),
    challenge: fromBase64url(json.challenge),
    user: { ...user, id: fromBase64url(user.id) },
    excludeCredentials: descriptors(json.excludeCredentials),
  };
}

/** The API's sign-in options as the browser wants them. */
export function requestOptions(json: JsonOptions): PublicKeyCredentialRequestOptions {
  const native = pkc()?.parseRequestOptionsFromJSON;
  if (native) return native(json);
  return {
    ...(json as unknown as PublicKeyCredentialRequestOptions),
    challenge: fromBase64url(json.challenge),
    allowCredentials: descriptors(json.allowCredentials),
  };
}

type AnyResponse = AuthenticatorResponse & {
  attestationObject?: ArrayBuffer;
  getTransports?: () => string[];
  authenticatorData?: ArrayBuffer;
  signature?: ArrayBuffer;
  userHandle?: ArrayBuffer | null;
};

/** A credential from create() or get() as JSON for the API. */
export function credentialJson(credential: PublicKeyCredential): Record<string, unknown> {
  // toJSON is typed as always there, but older browsers lack it.
  const withJson = credential as { toJSON?: () => unknown };
  if (typeof withJson.toJSON === "function") return withJson.toJSON() as Record<string, unknown>;
  const r = credential.response as AnyResponse;
  const response: Record<string, unknown> = { clientDataJSON: toBase64url(r.clientDataJSON) };
  if (r.attestationObject) {
    response.attestationObject = toBase64url(r.attestationObject);
    response.transports = r.getTransports?.() ?? [];
  }
  if (r.authenticatorData) response.authenticatorData = toBase64url(r.authenticatorData);
  if (r.signature) response.signature = toBase64url(r.signature);
  if (r.userHandle) response.userHandle = toBase64url(r.userHandle);
  return {
    id: credential.id,
    rawId: toBase64url(credential.rawId),
    type: credential.type,
    response,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    clientExtensionResults: credential.getClientExtensionResults(),
  };
}

/** Whether this browser can use passkeys at all. */
export const passkeysSupported = () => !!pkc() && typeof navigator.credentials?.get === "function";

/** Whether the email field can offer passkeys in the keyboard's suggestions. */
export async function autofillAvailable(): Promise<boolean> {
  try {
    return (await pkc()?.isConditionalMediationAvailable?.()) === true;
  } catch {
    return false;
  }
}

/** Whether this device can make a passkey itself (Face ID, fingerprint, Windows Hello…). */
export async function deviceCanMakePasskeys(): Promise<boolean> {
  try {
    return (await pkc()?.isUserVerifyingPlatformAuthenticatorAvailable()) === true;
  } catch {
    return false;
  }
}

/** A starting name for a new passkey: what kind of device made it. */
export function deviceName(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): string {
  if (/iphone/i.test(ua)) return "iPhone";
  if (/ipad/i.test(ua) || (ua.includes("Macintosh") && touchPoints > 1)) return "iPad";
  if (/android/i.test(ua)) return "Android";
  if (/macintosh|mac os x/i.test(ua)) return "Mac";
  if (/cros/i.test(ua)) return "Chromebook";
  if (/windows/i.test(ua)) return "Windows";
  if (/linux/i.test(ua)) return "Linux";
  return "Passkey";
}

/** What unlocks a passkey on this device, for the offer's wording. */
export function unlockName(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): string {
  const device = deviceName(ua, touchPoints);
  if (device === "iPhone" || device === "iPad") return "Face ID";
  if (device === "Mac") return "Touch ID";
  if (device === "Windows") return "Windows Hello";
  if (device === "Android") return "your fingerprint";
  return "your screen lock";
}

/** Cancelled by the person (or by us): not an error worth showing. */
export const wasCancelled = (e: unknown) =>
  e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "AbortError");

/** The browser's error in words for the person. */
export function passkeyMessage(e: unknown): string {
  if (e instanceof DOMException && e.name === "InvalidStateError")
    return "This device already has a passkey for your account.";
  if (e instanceof DOMException && e.name === "SecurityError")
    return "Passkeys don't work on this address. Open the app at pumpmap.app.";
  return (e as Error)?.message || "That passkey didn't work. Try again.";
}

/** Tells the device to stop offering a passkey the server no longer knows (where supported). */
export function forgetPasskey(rpId: string, credentialId: string) {
  pkc()
    ?.signalUnknownCredential?.({ rpId, credentialId })
    .catch(() => {});
}

// The one-time offer on Home after an email-code sign-in. "Not now" is kept on this device.
const OFFER_KEY = "pumpmap.passkeyOffer";
let justSignedInWithCode = false;

export function markCodeSignIn() {
  justSignedInWithCode = true;
}

/** True once after an email-code sign-in, unless the offer was turned down on this device. */
export function takeOffer(): boolean {
  const take = justSignedInWithCode;
  justSignedInWithCode = false;
  if (!take) return false;
  try {
    return localStorage.getItem(OFFER_KEY) !== "dismissed";
  } catch {
    return true;
  }
}

export function dismissOffer() {
  try {
    localStorage.setItem(OFFER_KEY, "dismissed");
  } catch {
    // Blocked storage: it may be offered again next time, which is harmless.
  }
}

/** Makes a passkey on this device for the signed-in account. Null if the person cancelled. */
export async function addPasskey(): Promise<Passkey | null> {
  const options = creationOptions(await api.passkeyOptions());
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create({ publicKey: options })) as PublicKeyCredential | null;
  } catch (e) {
    if (wasCancelled(e)) return null;
    throw new Error(passkeyMessage(e));
  }
  if (!credential) return null;
  return api.addPasskey(credentialJson(credential), deviceName());
}

/**
 * Signs in with a passkey: a dialog from the button, or `conditional` for the keyboard's
 * suggestions on the email field (waits until one is picked, or until `signal` aborts).
 * True when signed in; false if cancelled.
 */
export async function signInWithPasskey(opts: { conditional?: boolean; signal?: AbortSignal } = {}) {
  const json = await api.passkeySignInOptions();
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.get({
      publicKey: requestOptions(json),
      mediation: opts.conditional ? ("conditional" as CredentialMediationRequirement) : undefined,
      signal: opts.signal,
    })) as PublicKeyCredential | null;
  } catch (e) {
    if (wasCancelled(e)) return false;
    throw new Error(passkeyMessage(e));
  }
  if (!credential) return false;
  try {
    const { token, user } = await api.passkeySignIn(credentialJson(credential));
    signIn(token, user);
    return true;
  } catch (e) {
    // Removed in Settings, or the account is gone: stop the device offering it.
    if (e instanceof ApiError && e.status === 404) forgetPasskey(String(json.rpId), credential.id);
    throw e;
  }
}
