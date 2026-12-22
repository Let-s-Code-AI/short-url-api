import "./style.css";
import {
  ApiError,
  type User,
  absoluteShortUrl,
  createLink,
  getMe,
  getStats,
  login,
  logout,
  register,
} from "./api";
import { type StoredLink, addToHistory, loadHistory, saveHistory } from "./storage";

function $<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Brak elementu #${id} w index.html`);
  return node as T;
}

const createForm = $<HTMLFormElement>("create-form");
const urlInput = $<HTMLInputElement>("url-input");
const createButton = $<HTMLButtonElement>("create-button");
const createError = $("create-error");
const createResult = $("create-result");
const historyList = $("history");
const historyEmpty = $("history-empty");
const refreshAll = $<HTMLButtonElement>("refresh-all");
const statsForm = $<HTMLFormElement>("stats-form");
const codeInput = $<HTMLInputElement>("code-input");
const statsError = $("stats-error");
const statsResult = $("stats-result");

const sessionError = $("session-error");
const authForm = $<HTMLFormElement>("auth-form");
const emailInput = $<HTMLInputElement>("email-input");
const passwordInput = $<HTMLInputElement>("password-input");
const loginButton = $<HTMLButtonElement>("login-button");
const registerButton = $<HTMLButtonElement>("register-button");
const authError = $("auth-error");
const appView = $("app-view");
const userEmail = $("user-email");
const logoutButton = $<HTMLButtonElement>("logout-button");

let user: User | null = null;
let history: StoredLink[] = [];

function showError(node: HTMLElement, message: string): void {
  node.textContent = message;
  node.hidden = false;
}

function clear(node: HTMLElement): void {
  node.textContent = "";
  node.hidden = true;
}

function messageOf(err: unknown): string {
  return err instanceof ApiError ? err.message : "Coś poszło nie tak. Spróbuj ponownie.";
}

// textContent zamiast innerHTML: URL-e pochodzą od użytkownika, więc nie wolno ich wstawiać jako HTML.
function shortLink(shortUrl: string): HTMLAnchorElement {
  const full = absoluteShortUrl(shortUrl, window.location.origin);
  const a = document.createElement("a");
  a.href = full;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = full;
  return a;
}

async function copyText(text: string, button: HTMLButtonElement): Promise<void> {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Skopiowano";
  } catch {
    button.textContent = "Nie udało się";
  }
  setTimeout(() => {
    button.textContent = original;
  }, 1500);
}

function copyButton(shortUrl: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary small";
  button.textContent = "Kopiuj";
  button.addEventListener("click", () => {
    void copyText(absoluteShortUrl(shortUrl, window.location.origin), button);
  });
  return button;
}

function renderHistory(): void {
  historyList.replaceChildren(
    ...history.map((item) => {
      const li = document.createElement("li");

      const main = document.createElement("div");
      main.className = "history-main";
      const original = document.createElement("span");
      original.className = "muted truncate";
      original.title = item.url;
      original.textContent = item.url;
      main.append(shortLink(item.shortUrl), original);

      const clicks = document.createElement("span");
      clicks.className = "clicks";
      clicks.textContent = `${item.clicks} ${item.clicks === 1 ? "klik" : "kliki"}`;

      li.append(main, clicks, copyButton(item.shortUrl));
      return li;
    }),
  );
  historyEmpty.hidden = history.length > 0;
  refreshAll.disabled = history.length === 0;
}

function persist(): void {
  if (user) saveHistory(user.id, history);
  renderHistory();
}

// Przełącza widok i czyści wszystko, co zostało po poprzednim użytkowniku.
function setUser(next: User | null): void {
  user = next;
  history = next ? loadHistory(next.id) : [];
  authForm.hidden = next !== null;
  appView.hidden = next === null;
  userEmail.textContent = next?.email ?? "";
  createForm.reset();
  statsForm.reset();
  passwordInput.value = "";
  for (const node of [sessionError, authError, createError, createResult, statsError, statsResult]) {
    clear(node);
  }
  renderHistory();
}

// 401 oznacza, że sesja wygasła: wracamy do logowania zamiast pokazywać błąd przy formularzu.
function handleError(node: HTMLElement, err: unknown): void {
  if (err instanceof ApiError && err.status === 401) {
    setUser(null);
    showError(authError, "Sesja wygasła. Zaloguj się ponownie.");
  } else {
    showError(node, messageOf(err));
  }
}

async function authenticate(createAccount: boolean): Promise<void> {
  clear(sessionError);
  clear(authError);
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!email || !password) {
    showError(authError, "Wpisz e-mail i hasło.");
    return;
  }

  loginButton.disabled = registerButton.disabled = true;
  try {
    if (createAccount) await register(email, password);
    setUser(await login(email, password));
    authForm.reset();
  } catch (err) {
    showError(authError, messageOf(err));
  } finally {
    loginButton.disabled = registerButton.disabled = false;
  }
}

authForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void authenticate(false);
});

registerButton.addEventListener("click", () => {
  void authenticate(true);
});

logoutButton.addEventListener("click", async () => {
  clear(sessionError);
  try {
    await logout();
    setUser(null);
  } catch (err) {
    // nie udajemy wylogowania: ciasteczko i sesja nadal istnieją
    showError(sessionError, messageOf(err));
  }
});

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clear(createError);
  clear(createResult);

  const value = urlInput.value.trim();
  if (!value) {
    showError(createError, "Wpisz adres do skrócenia.");
    return;
  }

  createButton.disabled = true;
  const owner = user;
  try {
    const link = await createLink(value);
    if (user !== owner) return;
    history = addToHistory(history, {
      code: link.code,
      url: link.url,
      shortUrl: link.short_url,
      clicks: 0,
    });
    persist();

    createResult.replaceChildren(shortLink(link.short_url), copyButton(link.short_url));
    createResult.hidden = false;
    urlInput.value = "";
  } catch (err) {
    if (user === owner) handleError(createError, err);
  } finally {
    createButton.disabled = false;
  }
});

refreshAll.addEventListener("click", async () => {
  refreshAll.disabled = true;
  // allSettled: link, którego już nie ma w bazie (404), nie psuje odświeżania pozostałych
  const owner = user;
  const results = await Promise.allSettled(history.map((item) => getStats(item.code)));
  if (user !== owner) return;
  const expired = results.find(
    (r) => r.status === "rejected" && r.reason instanceof ApiError && r.reason.status === 401,
  );
  if (expired?.status === "rejected") {
    handleError(statsError, expired.reason);
    return;
  }
  history = history.map((item, i): StoredLink => {
    const res = results[i];
    return res.status === "fulfilled" ? { ...item, clicks: res.value.clicks } : item;
  });
  persist();
});

statsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clear(statsError);
  clear(statsResult);

  const code = codeInput.value.trim().toLowerCase();
  if (!code) {
    showError(statsError, "Wpisz kod linku.");
    return;
  }

  const owner = user;
  try {
    const stats = await getStats(code);
    if (user !== owner) return;
    statsResult.textContent = `${stats.code} → ${stats.url} (kliknięć: ${stats.clicks})`;
    statsResult.hidden = false;
  } catch (err) {
    if (user === owner) handleError(statsError, err);
  }
});

async function restoreSession(): Promise<void> {
  try {
    setUser(await getMe());
  } catch (err) {
    setUser(null);
    if (!(err instanceof ApiError && err.status === 401)) showError(sessionError, messageOf(err));
  }
}

void restoreSession();
