// @vitest-environment node
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { BLOCK_MESSAGE, checkCommand, commandFromEvent } from "./write-guard.mjs";

const ROOT = "/work/sounder";
const blocked = (command: string) => checkCommand(command, ROOT).blocked;

describe("write-guard: blocked commands", () => {
  it.each([
    ["redirect", "cat > src/a.ts"],
    ["append", "echo x >> tests/e2e/a.spec.ts"],
    ["redirect with quotes", 'printf "hi" > "src/ui/a.tsx"'],
    ["redirect with ./", "echo hi > ./tools/x.ts"],
    ["redirect, absolute path", `echo hi > ${ROOT}/src/x.ts`],
    ["redirect without space", "echo hi >src/x.ts"],
    ["clobber", "echo hi >| src/x.ts"],
    ["stdout number", "echo hi 1> src/x.ts"],
    ["tee", "echo hi | tee tools/x.ts"],
    ["tee -a", "echo hi | tee -a src/x.ts"],
    ["sed -i", "sed -i s/a/b/ src/x.ts"],
    ["sed -i with suffix", "sed -i '' 's/a/b/' src/x.ts"],
    ["sed -ie", "sed -ie 's/a/b/' tests/a.ts"],
    ["sed --in-place", "sed --in-place s/a/b/ src/x.ts"],
    ["heredoc", "cat <<EOF > src/a.ts\nhi\nEOF"],
    ["heredoc into tee", "tee src/a.ts <<'EOF'\nhi\nEOF"],
    ["after &&", "npm run check && echo x > src/a.ts"],
  ])("blocks %s", (_name, command) => {
    expect(blocked(command)).toBe(true);
  });
});

describe("write-guard: allowed commands", () => {
  it.each([
    ["read", "cat src/a.ts"],
    ["npm check", "npm run check 2>&1"],
    ["npm test", "npm run test:e2e"],
    ["null redirect", "npx vitest --run > /dev/null"],
    ["null and merge", "npm run lint > /dev/null 2>&1"],
    ["grep", "grep -r foo src"],
    ["pipe to grep", "cat src/a.ts | grep foo"],
    ["redirect outside guarded", "echo hi > /tmp/out.txt"],
    ["redirect to docs", "echo hi > docs/note.md"],
    ["redirect to similar name", "echo hi > resources/x.ts"],
    ["sed read only", "sed -n 1,5p src/a.ts"],
    ["sed -i outside", "sed -i s/a/b/ docs/a.md"],
    ["tee outside", "echo hi | tee /tmp/x"],
    ["compare", "test 2 -gt 1 && ls src"],
    ["git status", "git status --short"],
    ["empty", ""],
  ])("allows %s", (_name, command) => {
    expect(blocked(command)).toBe(false);
  });
});

describe("write-guard: event parsing", () => {
  it("reads tool_input.command", () => {
    expect(commandFromEvent({ tool_input: { command: "ls" } })).toBe("ls");
  });
  it("returns undefined for unknown shapes", () => {
    expect(commandFromEvent({})).toBeUndefined();
    expect(commandFromEvent(null)).toBeUndefined();
  });
});

describe("write-guard: as a hook process", () => {
  const run = (input: string) =>
    spawnSync("node", ["tools/hooks/write-guard.mjs"], { input, encoding: "utf8" });

  it("exits 2 with one line when the command writes into src/", () => {
    const result = run(JSON.stringify({ tool_input: { command: "cat > src/a.ts" } }));
    expect(result.status).toBe(2);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr.trim()).toBe(BLOCK_MESSAGE);
  });

  it("exits 0 for a command that only runs npm", () => {
    const result = run(JSON.stringify({ tool_input: { command: "npm run check" } }));
    expect(result.status).toBe(0);
  });

  it("exits 0 for malformed or empty input", () => {
    expect(run("not json").status).toBe(0);
    expect(run("").status).toBe(0);
  });
});
