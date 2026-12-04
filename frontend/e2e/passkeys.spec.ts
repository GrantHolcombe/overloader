// Passkeys with Chrome's virtual authenticator (DevTools protocol): it acts like a phone's
// built-in one (Face ID or a fingerprint), creating and signing real passkeys, and says yes
// to every prompt.
import type { Page } from "@playwright/test";
import { expect, signInAs, test } from "./fixtures";

async function addAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return {
    credentials: async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials,
  };
}

async function signOut(page: Page) {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/signin");
}

test("add a passkey after an email code, then sign in with it", async ({ page, signIn }) => {
  const device = await addAuthenticator(page);
  await signIn();

  // Home offers it once, right after the email-code sign-in.
  const offer = page.getByRole("region", { name: /Sign in faster next time/ });
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByRole("region", { name: "Passkey added" })).toBeVisible();
  expect(await device.credentials()).toHaveLength(1);

  // Settings lists it, named after the device.
  await page.goto("/settings");
  const list = page.getByRole("list", { name: "Passkeys" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText(/Added /);

  // Next time: no email, no code.
  await signOut(page);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page).toHaveURL("/");
  // Signed in with a passkey, so no offer.
  await expect(page.getByLabel("Find an exercise")).toBeVisible();
  await expect(page.getByRole("region", { name: /Sign in faster/ })).toHaveCount(0);

  await page.goto("/settings");
  await expect(page.getByRole("list", { name: "Passkeys" })).toContainText("last used");
});

test("Not now isn't asked again on this device", async ({ page, signIn }) => {
  await addAuthenticator(page);
  const email = await signIn();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("region", { name: /Sign in faster/ })).toHaveCount(0);

  await signOut(page);
  await signInAs(page, email);
  await expect(page.getByLabel("Find an exercise")).toBeVisible();
  await expect(page.getByRole("region", { name: /Sign in faster/ })).toHaveCount(0);

  // Settings can still add one.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page.getByRole("list", { name: "Passkeys" }).getByRole("listitem")).toHaveCount(1);
});

test("rename and remove; a removed passkey no longer signs in", async ({ page, signIn, allowConsole }) => {
  await addAuthenticator(page);
  await signIn();
  await page.getByRole("button", { name: "Not now" }).click();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  const list = page.getByRole("list", { name: "Passkeys" });
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await list.getByRole("button", { name: /^Rename/ }).click();
  const rename = page.getByRole("dialog", { name: "Rename passkey" });
  await rename.getByLabel("Name").fill("Gym phone");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(list).toContainText("Gym phone");

  await list.getByRole("button", { name: "Remove Gym phone" }).click();
  const confirm = page.getByRole("dialog", { name: "Remove passkey?" });
  await expect(confirm).toContainText("Gym phone stops working for PumpMap");
  await confirm.getByRole("button", { name: "Remove" }).click();
  await expect(list).toHaveCount(0);

  // The device still has it, but the account doesn't.
  allowConsole(/404/);
  await signOut(page);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page.getByRole("alert")).toHaveText(/isn't on a PumpMap account anymore/);
  await expect(page).toHaveURL("/signin");
});
