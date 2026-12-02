import { describe, expect, it } from "vitest";
import { chooseInstallOption, isIOS, isIOSSafari } from "./install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";

describe("chooseInstallOption", () => {
  it("offers nothing once installed", () => {
    expect(chooseInstallOption({ standalone: true, canPrompt: true, ios: true })).toBeNull();
  });
  it("prefers the browser's own prompt", () => {
    expect(chooseInstallOption({ standalone: false, canPrompt: true, ios: false })).toBe("prompt");
  });
  it("explains Add to Home Screen on iOS", () => {
    expect(chooseInstallOption({ standalone: false, canPrompt: false, ios: true })).toBe("ios");
  });
  it("offers nothing in browsers that can't install", () => {
    expect(chooseInstallOption({ standalone: false, canPrompt: false, ios: false })).toBeNull();
  });
});

describe("device checks", () => {
  it("spots iPhones and iPads that report as a Mac", () => {
    expect(isIOS(IPHONE, 5)).toBe(true);
    expect(isIOS(IPAD_AS_MAC, 5)).toBe(true);
    expect(isIOS(IPAD_AS_MAC, 0)).toBe(false); // a real Mac
  });
  it("tells Safari from other iOS browsers", () => {
    expect(isIOSSafari(IPHONE)).toBe(true);
    expect(isIOSSafari(CHROME_IOS)).toBe(false);
  });
});
