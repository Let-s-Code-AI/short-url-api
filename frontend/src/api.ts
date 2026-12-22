export interface LinkOut {
  code: string;
  short_url: string;
  url: string;
}

export interface LinkStats {
  code: string;
  url: string;
  clicks: number;
}

export interface User {
  id: number;
  email: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// FastAPI zwraca {detail: "tekst"} dla HTTPException i {detail: [{msg, ...}]} dla błędów walidacji (422).
async function errorMessage(res: Response, invalid: string): Promise<string> {
  if (res.status === 422) return invalid;
  try {
    const body: unknown = await res.json();
    if (body && typeof body === "object" && "detail" in body && typeof body.detail === "string") {
      return body.detail;
    }
  } catch {
    // odpowiedź bez JSON-a (np. błąd proxy), lecimy do komunikatu ogólnego
  }
  return `Błąd serwera (HTTP ${res.status})`;
}

const INVALID_URL = "Nieprawidłowy adres. Podaj pełny URL z http:// lub https://.";
const INVALID_CREDENTIALS = "Podaj poprawny e-mail i hasło (od 8 do 128 znaków).";

async function request<T>(path: string, init?: RequestInit, invalid = INVALID_URL): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(0, "Nie można połączyć się z API. Czy serwer działa?");
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res, invalid));
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

function postJson(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

// Sesja jest w ciasteczku HttpOnly; fetch dołącza je sam, bo API ma ten sam origin (proxy).
export function register(email: string, password: string): Promise<User> {
  return request<User>("/auth/register", postJson({ email, password }), INVALID_CREDENTIALS);
}

export function login(email: string, password: string): Promise<User> {
  return request<User>("/auth/login", postJson({ email, password }), INVALID_CREDENTIALS);
}

export function logout(): Promise<void> {
  return request<void>("/auth/logout", { method: "POST" });
}

export function getMe(): Promise<User> {
  return request<User>("/auth/me");
}

export function createLink(url: string): Promise<LinkOut> {
  return request<LinkOut>("/links", postJson({ url }));
}

export function getStats(code: string): Promise<LinkStats> {
  return request<LinkStats>(`/links/${encodeURIComponent(code)}/stats`);
}

// API zwraca ścieżkę względną (/r/{code}), a użytkownik chce skopiować pełny adres.
export function absoluteShortUrl(shortUrl: string, origin: string): string {
  return new URL(shortUrl, origin).toString();
}
