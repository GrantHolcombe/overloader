// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  creationOptions,
  credentialJson,
  deviceName,
  dismissOffer,
  fromBase64url,
  markCodeSignIn,
  passkeyMessage,
  requestOptions,
  takeOffer,
  toBase64url,
  unlockName,
  wasCancelled,
} from "./passkeys";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const PIXEL = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const bytes = (...b: number[]) => new Uint8Array(b);

describe("base64url", () => {
  it("round-trips every byte value without padding or + /", () => {
    const all = new Uint8Array(256).map((_, i) => i);
    const text = toBase64url(all);
    expect(text).not.toMatch(/[+/=]/);
    expect(new Uint8Array(fromBase64url(text))).toEqual(all);
  });
  it("matches the API's encoding", () => {
    expect(toBase64url(bytes(0xfb, 0xff))).toBe("-_8");
    expect(new Uint8Array(fromBase64url("-_8"))).toEqual(bytes(0xfb, 0xff));
  });
  it("reads only a view's own bytes", () => {
    const view = new Uint8Array([1, 2, 3, 4]).subarray(1, 3);
    expect(toBase64url(view)).toBe(toBase64url(bytes(2, 3)));
  });
});

describe("options from the API", () => {
  it("turns registration ids and challenge into bytes", () => {
    const options = creationOptions({
      challenge: "AQID",
      rp: { id: "localhost", name: "PumpMap" },
      user: { id: "BAU", name: "a@b.c", displayName: "a@b.c" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: [{ id: "Bg", type: "public-key", transports: ["internal"] }],
    });
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(bytes(1, 2, 3));
    expect(new Uint8Array(options.user.id as ArrayBuffer)).toEqual(bytes(4, 5));
    expect(options.user.name).toBe("a@b.c");
    expect(options.rp.name).toBe("PumpMap");
    const [excluded] = options.excludeCredentials!;
    expect(new Uint8Array(excluded.id as ArrayBuffer)).toEqual(bytes(6));
    expect(excluded.transports).toEqual(["internal"]);
  });
  it("turns sign-in options into bytes, with no accounts listed", () => {
    const options = requestOptions({ challenge: "AQID", rpId: "localhost", userVerification: "preferred" });
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(bytes(1, 2, 3));
    expect(options.rpId).toBe("localhost");
    expect(options.allowCredentials).toEqual([]);
  });
});

describe("credentialJson", () => {
  const base = {
    id: "Bg",
    rawId: bytes(6).buffer,
    type: "public-key",
    authenticatorAttachment: "platform",
    getClientExtensionResults: () => ({}),
  };
  it("encodes a new passkey with its transports", () => {
    const json = credentialJson({
      ...base,
      response: {
        clientDataJSON: bytes(1).buffer,
        attestationObject: bytes(2).buffer,
        getTransports: () => ["internal", "hybrid"],
      },
    } as unknown as PublicKeyCredential);
    expect(json).toEqual({
      id: "Bg",
      rawId: "Bg",
      type: "public-key",
      authenticatorAttachment: "platform",
      clientExtensionResults: {},
      response: { clientDataJSON: "AQ", attestationObject: "Ag", transports: ["internal", "hybrid"] },
    });
  });
  it("encodes a sign-in with its user handle", () => {
    const json = credentialJson({
      ...base,
      response: {
        clientDataJSON: bytes(1).buffer,
        authenticatorData: bytes(2).buffer,
        signature: bytes(3).buffer,
        userHandle: bytes(4).buffer,
      },
    } as unknown as PublicKeyCredential);
    expect(json.response).toEqual({
      clientDataJSON: "AQ",
      authenticatorData: "Ag",
      signature: "Aw",
      userHandle: "BA",
    });
  });
  it("uses the browser's own toJSON when there is one", () => {
    const own = { id: "x" };
    expect(credentialJson({ toJSON: () => own } as unknown as PublicKeyCredential)).toBe(own);
  });
});

describe("device names", () => {
  it("names the device that made the passkey", () => {
    expect(deviceName(IPHONE, 5)).toBe("iPhone");
    expect(deviceName(MAC, 5)).toBe("iPad"); // iPadOS says it's a Mac, with touch
    expect(deviceName(MAC, 0)).toBe("Mac");
    expect(deviceName(PIXEL, 5)).toBe("Android");
    expect(deviceName(WINDOWS, 0)).toBe("Windows");
    expect(deviceName("Something new", 0)).toBe("Passkey");
  });
  it("says what unlocks it", () => {
    expect(unlockName(IPHONE, 5)).toBe("Face ID");
    expect(unlockName(MAC, 0)).toBe("Touch ID");
    expect(unlockName(WINDOWS, 0)).toBe("Windows Hello");
    expect(unlockName(PIXEL, 5)).toBe("your fingerprint");
    expect(unlockName("Something new", 0)).toBe("your screen lock");
  });
});

describe("errors", () => {
  it("treats cancelling as not an error", () => {
    expect(wasCancelled(new DOMException("", "NotAllowedError"))).toBe(true);
    expect(wasCancelled(new DOMException("", "AbortError"))).toBe(true);
    expect(wasCancelled(new DOMException("", "InvalidStateError"))).toBe(false);
    expect(wasCancelled(new Error("boom"))).toBe(false);
  });
  it("explains a device that already has one", () => {
    expect(passkeyMessage(new DOMException("", "InvalidStateError"))).toMatch(/already has a passkey/);
  });
});

describe("the offer after an email-code sign-in", () => {
  beforeEach(() => localStorage.clear());

  it("shows once per sign-in", () => {
    expect(takeOffer()).toBe(false);
    markCodeSignIn();
    expect(takeOffer()).toBe(true);
    expect(takeOffer()).toBe(false);
  });
  it("isn't asked again on this device after Not now", () => {
    dismissOffer();
    markCodeSignIn();
    expect(takeOffer()).toBe(false);
  });
});
