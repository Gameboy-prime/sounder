import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const notice = readFileSync(join(process.cwd(), "NOTICE.md"), "utf8");

describe("NOTICE.md", () => {
  it("records the word list source and licence", () => {
    expect(notice).toContain("https://github.com/orgtre/google-books-ngram-frequency");
    expect(notice).toContain("e20471c15a758be3362b16d07870b34df4f7ccc3");
    expect(notice).toContain("CC BY 3.0");
    expect(notice).toContain("https://creativecommons.org/licenses/by/3.0/");
  });

  it("records the blocklist source and licence", () => {
    expect(notice).toContain(
      "https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words",
    );
    expect(notice).toContain("5faf2ba42d7b1c0977169ec3611df25a3c08eb13");
    expect(notice).toContain("CC BY 4.0");
    expect(notice).toContain("https://creativecommons.org/licenses/by/4.0/");
  });

  it("names each allowlist word and the reason", () => {
    const allowlist = readFileSync(join(process.cwd(), "tools/word-list/allowlist.txt"), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));
    expect(allowlist).toHaveLength(13);
    for (const word of allowlist) expect(notice, word).toMatch(new RegExp(`\\b${word}\\b`));
    expect(/carer|clinician/.test(notice)).toBe(true);
  });
});
