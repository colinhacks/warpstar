import { describe, expect, it } from "vitest";
import { lastToken, parseSuggestions, suggestionQuery, withSuggestion } from "./suggest";

describe("lastToken", () => {
  it("takes the text after the last space or comma", () => {
    expect(lastToken("colinhacks/zod, vercel/ne")).toEqual({ start: 16, text: "vercel/ne" });
    expect(lastToken("a b,c")).toEqual({ start: 4, text: "c" });
  });

  it("is the whole value when there is one token", () => {
    expect(lastToken("zod")).toEqual({ start: 0, text: "zod" });
  });

  it("is empty after a trailing separator", () => {
    expect(lastToken("zod ")).toEqual({ start: 4, text: "" });
    expect(lastToken("zod,")).toEqual({ start: 4, text: "" });
    expect(lastToken("")).toEqual({ start: 0, text: "" });
  });
});

describe("suggestionQuery", () => {
  it("searches once the last token has two characters", () => {
    expect(suggestionQuery("z")).toBeNull();
    expect(suggestionQuery("zo")).toBe("zo");
    expect(suggestionQuery("colinhacks/zod b")).toBeNull();
    expect(suggestionQuery("colinhacks/zod bu")).toBe("bu");
  });

  it("doesn't search while a token is being separated", () => {
    expect(suggestionQuery("zod ")).toBeNull();
  });

  it("doesn't search a link", () => {
    expect(suggestionQuery("https://github.com/colinhacks")).toBeNull();
    expect(suggestionQuery("http:")).toBeNull();
    expect(suggestionQuery("github.com/colin")).toBeNull();
    expect(suggestionQuery("www.github.com")).toBeNull();
    expect(suggestionQuery("zod git@github.com:colin")).toBeNull();
  });

  it("still searches names that start like a link", () => {
    expect(suggestionQuery("githu")).toBe("githu");
    expect(suggestionQuery("http")).toBe("http");
  });
});

describe("withSuggestion", () => {
  it("replaces the last token", () => {
    expect(withSuggestion("colinhacks/zod, vercel/ne", "vercel/next.js")).toBe(
      "colinhacks/zod, vercel/next.js",
    );
    expect(withSuggestion("zo", "colinhacks/zod")).toBe("colinhacks/zod");
  });
});

describe("parseSuggestions", () => {
  it("keeps well-formed repos", () => {
    expect(
      parseSuggestions({
        repos: [{ fullName: "colinhacks/zod", stars: 42000 }, { fullName: "x" }, null, "y"],
      }),
    ).toEqual([{ fullName: "colinhacks/zod", stars: 42000 }]);
  });

  it("answers [] for anything else", () => {
    expect(parseSuggestions({ error: "unavailable", repos: [] })).toEqual([]);
    expect(parseSuggestions({ error: "unavailable" })).toEqual([]);
    expect(parseSuggestions(null)).toEqual([]);
  });
});
