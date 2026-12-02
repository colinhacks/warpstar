import { afterEach, describe, expect, it, vi } from "vitest";
import { searchRepos } from "./_db";
import { GET } from "./search";

vi.mock("./_db", () => ({ searchRepos: vi.fn() }));

afterEach(() => vi.mocked(searchRepos).mockReset());

const search = (q: string) =>
  GET(new Request(`http://localhost/api/search?q=${encodeURIComponent(q)}`));

describe("GET /api/search", () => {
  it("returns the box's matches", async () => {
    vi.mocked(searchRepos).mockResolvedValue([{ fullName: "colinhacks/zod", stars: 42000 }]);
    const response = await search(" zod ");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      repos: [{ fullName: "colinhacks/zod", stars: 42000 }],
    });
    expect(searchRepos).toHaveBeenCalledWith("zod");
  });

  it("answers a single letter with nothing, without asking the box", async () => {
    const response = await search("z");
    expect(await response.json()).toEqual({ repos: [] });
    expect(searchRepos).not.toHaveBeenCalled();
  });

  it("says so when the box doesn't answer, and isn't cached", async () => {
    vi.mocked(searchRepos).mockResolvedValue(null);
    const response = await search("zod");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
