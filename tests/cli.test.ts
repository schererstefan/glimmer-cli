import { afterEach, describe, expect, it, vi } from "vitest";
import { runLoop } from "@/src/agent/loop";
import {
  buildJsonAnswer,
  exitCodeForRun,
  ollamaHintForRun,
  parseArgs,
} from "@/src/cli";
import { MockProvider } from "@/src/providers/mock";
import type { ModelProvider } from "@/src/providers/types";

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

describe("exitCodeForRun", () => {
  it("returns 0 on success", () => {
    expect(exitCodeForRun({ error: undefined })).toBe(0);
    expect(exitCodeForRun({})).toBe(0);
  });

  it("returns 1 on provider error", () => {
    expect(exitCodeForRun({ error: "provider_error" })).toBe(1);
  });

  it("returns 1 on max_rounds error", () => {
    expect(exitCodeForRun({ error: "max_rounds" })).toBe(1);
  });
});

describe("buildJsonAnswer", () => {
  const meta = { latencyMs: 12, provider: "mock", model: "mock-glimmer-v1" };

  it("includes error on failure", () => {
    const answer = buildJsonAnswer(
      { text: "partial", toolCalls: [], error: "provider_error" },
      meta,
    );
    expect(answer.type).toBe("answer");
    expect(answer.text).toBe("partial");
    expect(answer.toolCalls).toEqual([]);
    expect(answer.latencyMs).toBe(12);
    expect(answer.provider).toBe("mock");
    expect(answer.model).toBe("mock-glimmer-v1");
    expect(answer.error).toBe("provider_error");
    expect("error" in answer).toBe(true);
    expect(JSON.stringify(answer)).toContain('"error":"provider_error"');
  });

  it("omits error on success", () => {
    const answer = buildJsonAnswer({ text: "hi", toolCalls: [] }, meta);
    expect(answer.error).toBeUndefined();
    expect("error" in answer).toBe(false);
    expect(JSON.stringify(answer)).not.toContain('"error"');
  });
});

describe("runLoop result maps to exit code and JSON error", () => {
  it("maps provider error to exit 1 and answer with error", async () => {
    const failingProvider = {
      id: "failing",
      model: "failing",
      async *chat() {
        yield { type: "text" as const, text: "partial failure text" };
        yield { type: "done" as const, reason: "error" as const };
      },
      async complete() {
        return { text: "", toolCalls: [] };
      },
    } as unknown as ModelProvider;

    const result = await runLoop({
      provider: failingProvider,
      messages: [{ role: "user", content: "hello" }],
    });
    expect(result.error).toBe("provider_error");
    expect(exitCodeForRun(result)).toBe(1);
    const answer = buildJsonAnswer(result, {
      latencyMs: 5,
      provider: failingProvider.id,
      model: failingProvider.model,
    });
    expect(answer.error).toBe("provider_error");
    expect("error" in answer).toBe(true);
  });

  it("maps success to exit 0 and answer without error", async () => {
    const provider = new MockProvider();
    const result = await runLoop({
      provider,
      messages: [{ role: "user", content: "Hello, how are you?" }],
    });
    expect(result.error).toBeUndefined();
    expect(exitCodeForRun(result)).toBe(0);
    const answer = buildJsonAnswer(result, {
      latencyMs: 5,
      provider: provider.id,
      model: provider.model,
    });
    expect(answer.error).toBeUndefined();
    expect("error" in answer).toBe(false);
  });
});
