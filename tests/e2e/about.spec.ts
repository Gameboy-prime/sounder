import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
  highlightedScanLabel,
  longHold,
  openApp,
  openFromMore,
  scanListTo,
  wake,
} from "./helpers/switch";

const { version: version_ } = JSON.parse(readFileSync("package.json", "utf8")) as {
  version: string;
};

/** About with the switch alone (settings-and-learn Requirement 32.4). */
test.describe("About with the switch alone", () => {
  test("opens from More and shows the disclaimer and the version, and a long hold returns", async ({
    page,
  }) => {
    await openApp(page);
    await wake(page);
    await openFromMore(page, "About");
    await expect(page.getByTestId("about")).toBeVisible();
    await expect(page.getByRole("heading", { name: "About Sounder" })).toBeVisible();
    await expect(highlightedScanLabel(page)).toHaveText("Story");

    await scanListTo(page, "Not a medical device");
    await expect(
      page.getByText(
        "Sounder is not a medical device. Do not rely on it as the only way to call for help.",
      ),
    ).toBeVisible();
    await scanListTo(page, "Version");
    const version = page.getByTestId("about-version");
    await expect(version).toHaveText(`Version ${version_}`);
    // The section is brought fully into the list's visible area (Requirement 22.9).
    const list = await page.getByTestId("scan-list").boundingBox();
    const box = await version.boundingBox();
    expect(list && box && box.y >= list.y && box.y + box.height <= list.y + list.height).toBe(true);

    await longHold(page);
    await expect(page.getByTestId("compose")).toBeVisible();
  });
});
