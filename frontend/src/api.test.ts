import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  absoluteShortUrl,
  createLink,
  getStats,
  login,
  logout,
  register,
} from "./api";
import { MAX_ITEMS, type StoredLink, addToHistory, loadHistory, saveHistory } from "./storage";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

const link = (code: string): StoredLink => ({
  code,
  url: `https://example.com/${code}`,
  shortUrl: `/r/${code}`,
  clicks: 0,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("createLink wysyła JSON i zwraca odpowiedź", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ code: "ab12", short_url: "/r/ab12", url: "https://example.com/" }, 201),
      );
    vi.stubGlobal("fetch", fetchMock);

    const out = await createLink("https://example.com");

    expect(out.code).toBe("ab12");
    const [path, init] = fetchMock.mock.calls[0];
    expect(path).toBe("/links");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ url: "https://example.com" });
  });

  it("tłumaczy 422 na czytelny komunikat", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: [{ msg: "x" }] }, 422)));

    await expect(createLink("nie-url")).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("Nieprawidłowy adres"),
    });
  });

  it("używa detail z HTTPException (404)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ detail: "Nie ma takiego kodu" }, 404)),
    );

    await expect(getStats("zzzz")).rejects.toMatchObject({
      status: 404,
      message: "Nie ma takiego kodu",
    });
  });

  it("zwraca ogólny błąd, gdy odpowiedź nie jest JSON-em", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Bad Gateway", { status: 502 })));

    await expect(getStats("ab12")).rejects.toMatchObject({
      status: 502,
      message: "Błąd serwera (HTTP 502)",
    });
  });

  it("zgłasza ApiError, gdy sieć nie działa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    const err = await getStats("ab12").catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0 });
  });

  it("koduje kod w ścieżce statystyk", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ code: "a/b", url: "u", clicks: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await getStats("a/b");

    expect(fetchMock.mock.calls[0][0]).toBe("/links/a%2Fb/stats");
  });

  it("absoluteShortUrl dokleja origin", () => {
    expect(absoluteShortUrl("/r/ab12", "http://localhost:5173")).toBe("http://localhost:5173/r/ab12");
  });
});

describe("auth", () => {
  it.each([
    ["/auth/register", register],
    ["/auth/login", login],
  ])("%s wysyła e-mail i hasło", async (path, call) => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 1, email: "a@example.com" }));
    vi.stubGlobal("fetch", fetchMock);

    await call("a@example.com", "tajne-haslo");

    expect(fetchMock.mock.calls[0][0]).toBe(path);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: "a@example.com",
      password: "tajne-haslo",
    });
  });

  it("logout obsługuje 204 bez treści", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(logout()).resolves.toBeUndefined();
  });

  it("przy 422 nie mówi o adresie URL", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: [] }, 422)));

    await expect(register("x", "y")).rejects.toMatchObject({
      message: expect.stringContaining("e-mail"),
    });
  });
});

describe("storage", () => {
  it("zapisuje i odczytuje historię", () => {
    const storage = memoryStorage();
    saveHistory(1, [link("aaaa")], storage);

    expect(loadHistory(1, storage)).toEqual([link("aaaa")]);
    expect(loadHistory(2, storage)).toEqual([]);
  });

  it("ignoruje uszkodzony JSON i wpisy o złym kształcie", () => {
    expect(loadHistory(1, memoryStorage({ "short-url:history:1": "{nie json" }))).toEqual([]);
    const raw = JSON.stringify([link("aaaa"), { code: 1 }]);
    expect(loadHistory(1, memoryStorage({ "short-url:history:1": raw }))).toEqual([link("aaaa")]);
  });

  it("addToHistory stawia nowy na górze i usuwa duplikat kodu", () => {
    const items = addToHistory([link("aaaa"), link("bbbb")], link("bbbb"));

    expect(items.map((i) => i.code)).toEqual(["bbbb", "aaaa"]);
  });

  it("addToHistory ogranicza długość historii", () => {
    let items: StoredLink[] = [];
    for (let i = 0; i < MAX_ITEMS + 5; i++) items = addToHistory(items, link(`c${i}`));

    expect(items).toHaveLength(MAX_ITEMS);
    expect(items[0].code).toBe(`c${MAX_ITEMS + 4}`);
  });
});
