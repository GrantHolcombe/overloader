// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { stopPhoneLinks } from "./phone-links";

describe("stopPhoneLinks", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
  });

  it("adds format-detection telephone=no", () => {
    stopPhoneLinks();
    const tag = document.head.querySelector('meta[name="format-detection"]');
    expect(tag?.getAttribute("content")).toBe("telephone=no");
  });

  it("adds it only once", () => {
    stopPhoneLinks();
    stopPhoneLinks();
    expect(document.head.querySelectorAll('meta[name="format-detection"]')).toHaveLength(1);
  });
});
