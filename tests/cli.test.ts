import { afterEach, describe, expect, it, vi } from "vitest";
import { ollamaHintForRun, parseArgs } from "@/src/cli";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseArgs", () => {
  it("returns defaults with no args", () => {
    expect(parseArgs([])).toEqual({
      help: false,
      verbose: false,
      json: false,
      provider: "glimmer",
    });
  });

  it("parses flags, provider, model, and prompt", () => {
    const args = parseArgs([
      "--verbose",
      "--json",
      "--provider",
      "mock",
      "--model",
      "mock-glimmer-v1",
      "hello",
      "there",
    ]);
    expect(args.verbose).toBe(true);
    expect(args.json).toBe(true);
    expect(args.provider).toBe("mock");
    expect(args.model).toBe("mock-glimmer-v1");
    expect(args.prompt).toBe("hello there");
  });

  it("parses --help", () => {
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["-h"]).help).toBe(true);
  });

  it("exits(1) on unknown flag", () => {
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => parseArgs(["--bogus"])).toThrow("process.exit");
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("exits(1) on unknown provider", () => {
    const exit = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => parseArgs(["--provider", "bogus"])).toThrow("process.exit");
    expect(exit).toHaveBeenCalledWith(1);
  });
});

describe("ollamaHintForRun", () => {
  it("returns an actionable hint for Ollama unreachable provider errors", () => {
    const hint = ollamaHintForRun(
      "provider_error",
      "[ollama unreachable at http://localhost:11434: fetch failed]",
    );
    expect(hint).toContain("ollama serve");
    expect(hint).toContain("pnpm glimmer:setup");
    expect(hint).toContain("--provider mock");
  });

  it("returns null for non-provider errors", () => {
    expect(
      ollamaHintForRun(
        undefined,
        "[ollama unreachable at http://localhost:11434: x]",
      ),
    ).toBeNull();
    expect(
      ollamaHintForRun(
        "max_rounds",
        "[ollama unreachable at http://localhost:11434: x]",
      ),
    ).toBeNull();
  });

  it("returns null when the text is not an Ollama unreachable failure", () => {
    expect(ollamaHintForRun("provider_error", "some other failure")).toBeNull();
  });
});
