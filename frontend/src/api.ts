import axios from "axios";
export type User = {
  id: string;
  email: string;
  full_name: string;
  storage_used: number;
  storage_quota: number;
};
export type Item = {
  id: string;
  name: string;
  size?: number;
  mime_type?: string;
  updated_at: string;
  deleted_at?: string;
  parent_id?: string | null;
  folder_id?: string | null;
};
export type Tokens = { access_token: string; refresh_token: string };
export const api = axios.create({ baseURL: "/api/v1" });
export let session: Tokens | null = JSON.parse(
  sessionStorage.getItem("cloudbox") || "null",
);
export function save(value: Tokens | null) {
  session = value;
  if (value) sessionStorage.setItem("cloudbox", JSON.stringify(value));
  else sessionStorage.removeItem("cloudbox");
}
let refresh: Promise<void> | undefined;
api.interceptors.request.use((c) => {
  if (session && !c.url?.startsWith("/auth/"))
    c.headers.Authorization = "Bearer " + session.access_token;
  return c;
});
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const c = e.config;
    if (
      e.response?.status !== 401 ||
      !session ||
      c.retry ||
      !c.headers.Authorization
    )
      throw e;
    c.retry = true;
    const current = session;
    if (c.headers.Authorization === "Bearer " + current.access_token) {
      refresh ??= api
        .post<Tokens>("/auth/refresh", { refresh_token: current.refresh_token })
        .then((r) => {
          if (session === current) save(r.data);
        })
        .catch((err) => {
          if (
            session === current &&
            [400, 401, 403].includes(err.response?.status)
          ) {
            save(null);
            location.replace("/");
          }
          throw err;
        })
        .finally(() => {
          refresh = undefined;
        });
      await refresh;
    }
    return api.request(c);
  },
);
export function message(e: unknown) {
  if (!axios.isAxiosError(e)) return "Не удалось выполнить действие";
  return (
    (
      {
        400: "Проверьте введённые данные",
        401: "Неверная почта или пароль",
        403: "Нет доступа",
        404: "Объект не найден",
        409: "Такое имя или адрес уже используется",
        413: "Превышен лимит хранилища",
        500: "Ошибка сервера. Проверьте работу API",
        502: "Сервер недоступен",
      } as Record<number, string>
    )[e.response?.status || 0] || "Нет соединения с сервером"
  );
}
export const folder = (x: Item) => x.size === undefined;
export const path = (x: Item) => (folder(x) ? "/folders/" : "/files/") + x.id;
export async function list(kind: "files" | "folders", id: string | null) {
  const result: Item[] = [];
  for (;;) {
    const { data } = await api.get<{ items: Item[] }>("/" + kind, {
      params: {
        [kind === "files" ? "folder_id" : "parent_id"]: id,
        offset: result.length,
        limit: 100,
      },
    });
    const page = data.items || [];
    result.push(...page);
    if (page.length < 100) return result;
  }
}
export async function download(x: Item) {
  const { data } = await api.get<Blob>(path(x) + "/download", {
    responseType: "blob",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = x.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
