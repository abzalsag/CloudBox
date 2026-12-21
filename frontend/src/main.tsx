import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  useLocation,
  useNavigate,
  useParams,
  Routes,
  Route,
} from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  Folder,
  Files,
  HardDrive,
  LogOut,
  Upload,
  FolderPlus,
  Search,
  Trash2,
  LayoutGrid,
  List,
  Download,
  FolderInput,
  Pencil,
  RotateCcw,
  FileText,
  Image,
  Film,
  Music,
  X,
  ArrowLeft,
  RefreshCw,
  CloudUpload,
  Info,
} from "lucide-react";
import { Brand } from "./Brand";
import { lazy, Suspense } from "react";
const Auth = lazy(() => import("./Auth"));
import {
  api,
  save,
  session,
  message,
  list,
  folder,
  path,
  download,
  type User,
  type Item,
} from "./api";
import "./style.css";
function bytes(n: number) {
  const i = Math.min(4, Math.floor(Math.log2(Math.max(1, n)) / 10));
  return (
    Number((n / 1024 ** i).toFixed(1)) + " " + ["Б", "КБ", "МБ", "ГБ", "ТБ"][i]
  );
}
const date = (x: Item) =>
  new Date(x.deleted_at || x.updated_at).toLocaleDateString("ru-RU");
function SymbolIcon({ item: x }: { item: Item }) {
  if (folder(x)) return <Folder fill="#77acff" color="#609cff" />;
  const Icon =
    (
      { image: Image, video: Film, audio: Music } as Record<
        string,
        typeof Image
      >
    )[x.mime_type?.split("/")[0] || ""] || FileText;
  return (
    <Icon
      color={Icon === Image ? "#089e87" : Icon === Film ? "#8655db" : "#5071e5"}
    />
  );
}
type Action =
  | "Новая папка"
  | "Переименовать"
  | "Переместить"
  | "В корзину"
  | "Удалить навсегда"
  | "Свойства";
function Dialog({
  action,
  item,
  close,
  submit,
  busy,
  error,
}: {
  action: Action;
  item?: Item;
  close: () => void;
  submit: (value: string, dest: string | null) => void;
  busy: boolean;
  error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, set] = useState(item?.name || ""),
    [trail, go] = useState<Item[]>([]),
    [options, update] = useState<Item[]>(),
    [problem, fail] = useState("");
  const dest = trail.at(-1)?.id || null;
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    if (action === "Переместить") {
      update(undefined);
      fail("");
      list("folders", dest)
        .then((r) => {
          if (active) update(r.filter((x) => x.id !== item?.id));
        })
        .catch((e) => {
          if (active) fail(message(e));
        });
    }
    return () => {
      active = false;
    };
  }, [dest]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(name.trim(), dest);
        }}
      >
        <header>
          <h3>{action}</h3>
          <button type="button" aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </header>
        {action === "Новая папка" || action === "Переименовать" ? (
          <input
            className="field"
            aria-label="Название"
            autoFocus
            required
            pattern=".*\S.*"
            placeholder="Название"
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        ) : (
          <b className="break-all">{name}</b>
        )}
        {action === "Переместить" && (
          <div className="picker">
            <button
              type="button"
              disabled={!dest}
              onClick={() => go(trail.slice(0, -1))}
            >
              <ArrowLeft />
              {trail.at(-1)?.name || "Мои файлы"}
            </button>
            {options?.map((x) => (
              <button
                type="button"
                key={x.id}
                onClick={() => go([...trail, x])}
              >
                <SymbolIcon item={x} />
                {x.name}
              </button>
            ))}
            <p>
              {problem ||
                (!options
                  ? "Загрузка…"
                  : !options.length
                    ? "Нет вложенных папок"
                    : "")}
            </p>
          </div>
        )}
        {action === "Свойства" && item ? (
          <p>
            {item.mime_type || "Папка"} {folder(item) ? "" : bytes(item.size!)}{" "}
            · {date(item)}
          </p>
        ) : null}
        {action === "Удалить навсегда" && (
          <p>Содержимое будет удалено без возможности восстановления.</p>
        )}
        <small role="alert">{error}</small>
        <footer>
          <button type="button" onClick={close}>
            Закрыть
          </button>
          {action !== "Свойства" && (
            <button
              disabled={busy || (action === "Переместить" && !options)}
              className={
                "primary " + (action === "Удалить навсегда" ? "danger" : "")
              }
            >
              {action === "Новая папка"
                ? "Создать"
                : action === "Переместить"
                  ? "Переместить сюда"
                  : action}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
function Drive() {
  const { id } = useParams(),
    trash = useLocation().pathname === "/trash",
    nav = useNavigate();
  const [user, profile] = useState<User>(),
    [items, show] = useState<Item[]>(),
    [parent, parentSet] = useState<Item>(),
    [query, search] = useState(""),
    [grid, layout] = useState(false),
    [busy, status] = useState(""),
    [error, fail] = useState(""),
    [version, reload] = useState(0),
    [modal, open] = useState<{ action: Action; item?: Item }>(),
    [drag, hover] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    show(undefined);
    parentSet(undefined);
    Promise.all([
      api.get<User>("/me"),
      id ? api.get<Item>("/folders/" + id) : undefined,
      trash
        ? api
            .get("/trash")
            .then((r) => [r.data.folders, r.data.files] as Item[][])
        : Promise.all([list("folders", id || null), list("files", id || null)]),
    ])
      .then(([u, p, groups]) => {
        if (active) {
          profile(u.data);
          parentSet(p?.data);
          show(groups.flat());
        }
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [id, trash, version]);
  function refresh() {
    reload((v) => v + 1);
  }
  async function run(fn: () => Promise<unknown>, sync = true) {
    if (busy) return;
    status("Выполняется…");
    fail("");
    try {
      await fn();
      if (sync) {
        open(undefined);
        refresh();
      }
    } catch (e) {
      fail(message(e));
    } finally {
      status("");
    }
  }
  function upload(files: File[]) {
    if (trash || !files.length || !items) return;
    run(async () => {
      const problems: string[] = [];
      for (const [i, f] of files.entries()) {
        status("Загрузка " + (i + 1) + " / " + files.length + " · " + f.name);
        const body = new FormData();
        body.append("file", f);
        if (id) body.append("folder_id", id);
        try {
          await api.post("/files", body);
        } catch (e) {
          problems.push(f.name + ": " + message(e));
        }
      }
      fail(problems.join(" · "));
    });
  }
  function submit(name: string, dest: string | null) {
    const x = modal?.item;
    run(async () => {
      if (!x) return api.post("/folders", { name, parent_id: id || null });
      switch (modal?.action) {
        case "Переименовать":
          return api.patch(path(x), { name });
        case "Переместить":
          return api.patch(path(x) + "/move", {
            [folder(x) ? "parent_id" : "folder_id"]: dest,
          });
        case "В корзину":
          return api.delete(path(x));
        case "Удалить навсегда":
          return api.delete("/trash" + path(x));
      }
    });
  }
  const filtered = items?.filter((x) =>
    x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <main className="drive">
      <aside>
        <Brand />
        <nav>
          <Link className={!trash ? "active" : ""} to="/">
            <Files />
            Мои файлы
          </Link>
          <Link className={trash ? "active" : ""} to="/trash">
            <Trash2 />
            Корзина
          </Link>
        </nav>
        {user && (
          <div className="storage">
            <b className="flex gap-2">
              <HardDrive />
              Хранилище
            </b>
            <progress value={user.storage_used} max={user.storage_quota || 1} />
            <p>
              {bytes(user.storage_used)} из {bytes(user.storage_quota)}
            </p>
          </div>
        )}
        <button
          title="Выйти"
          onClick={() =>
            run(async () => {
              try {
                await api.post("/auth/logout", {
                  refresh_token: session?.refresh_token,
                });
              } finally {
                save(null);
                location.replace("/");
              }
            }, false)
          }
        >
          <LogOut />
          Выйти
        </button>
      </aside>
      <section
        onDragOver={(e) => {
          e.preventDefault();
          hover(!trash);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            hover(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          upload(Array.from(e.dataTransfer.files));
        }}
      >
        {drag && <div className="drop">Отпустите файлы для загрузки</div>}
        <header>
          <div className="field">
            <Search />
            <input
              type="search"
              placeholder="Поиск в этой папке"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {user && (
            <div className="person">
              <span>{user.full_name[0]}</span>
              <div>
                <b>{user.full_name}</b>
                <p>{user.email}</p>
              </div>
            </div>
          )}
        </header>
        <div className="toolbar">
          {id && (
            <Link
              title="Назад"
              to={parent?.parent_id ? "/folder/" + parent.parent_id : "/"}
            >
              <ArrowLeft />
            </Link>
          )}
          <h1>{trash ? "Корзина" : parent?.name || "Мои файлы"}</h1>
          {!trash && (
            <>
              <button
                className="outline"
                disabled={!!busy || !items}
                onClick={() => {
                  fail("");
                  open({ action: "Новая папка" });
                }}
              >
                <FolderPlus />
                Новая папка
              </button>
              <button
                className="primary"
                disabled={!!busy || !items}
                onClick={() => input.current?.click()}
              >
                <Upload />
                Загрузить
              </button>
              <input
                hidden
                type="file"
                multiple
                ref={input}
                onChange={(e) => {
                  upload(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </>
          )}
        </div>
        <header className="controls">
          <p>{items ? "Объектов: " + filtered?.length : ""}</p>
          <button
            title="Обновить"
            onClick={() => {
              fail("");
              refresh();
            }}
          >
            <RefreshCw />
          </button>
          <button
            title="Список"
            className={!grid ? "active" : ""}
            onClick={() => layout(false)}
          >
            <List />
          </button>
          <button
            title="Сетка"
            className={grid ? "active" : ""}
            onClick={() => layout(true)}
          >
            <LayoutGrid />
          </button>
        </header>
        {busy && <p role="status">{busy}</p>}
        {error && !modal && <small role="alert">{error}</small>}
        {!items && !error && <p>Загрузка…</p>}
        {filtered?.length === 0 && (
          <div className="empty">
            {trash ? <Trash2 /> : <CloudUpload />}
            <h3>
              {query
                ? "Ничего не найдено"
                : trash
                  ? "Корзина пуста"
                  : "Здесь пока пусто"}
            </h3>
            {!trash && !query && (
              <p>Перетащите файлы сюда или нажмите «Загрузить»</p>
            )}
          </div>
        )}
        <div className={grid ? "tiles" : "rows"}>
          {filtered?.map((x) => {
            const ask = (action: Action) => {
              fail("");
              open({ action, item: x });
            };
            const get = () => run(() => download(x), false);
            return (
              <article key={path(x)}>
                <button
                  className="name"
                  title={x.name}
                  onClick={() =>
                    trash
                      ? ask("Свойства")
                      : folder(x)
                        ? nav("/folder/" + x.id)
                        : get()
                  }
                >
                  <SymbolIcon item={x} />
                  <b>{x.name}</b>
                </button>
                <p>{folder(x) ? "Папка" : bytes(x.size!)}</p>
                <p>{date(x)}</p>
                <div className="actions">
                  {trash ? (
                    <button
                      title="Восстановить"
                      onClick={() =>
                        run(() => api.post("/trash" + path(x) + "/restore"))
                      }
                    >
                      <RotateCcw />
                    </button>
                  ) : (
                    <>
                      {!folder(x) && (
                        <button title="Скачать" onClick={get}>
                          <Download />
                        </button>
                      )}
                      <button
                        title="Свойства"
                        onClick={() =>
                          run(
                            async () =>
                              open({
                                action: "Свойства",
                                item: (await api.get(path(x))).data,
                              }),
                            false,
                          )
                        }
                      >
                        <Info />
                      </button>
                      <button
                        title="Переименовать"
                        onClick={() => ask("Переименовать")}
                      >
                        <Pencil />
                      </button>
                      <button
                        title="Переместить"
                        onClick={() => ask("Переместить")}
                      >
                        <FolderInput />
                      </button>
                    </>
                  )}
                  <button
                    title={trash ? "Удалить навсегда" : "В корзину"}
                    onClick={() =>
                      ask(trash ? "Удалить навсегда" : "В корзину")
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      {modal && (
        <Dialog
          {...modal}
          error={error}
          submit={submit}
          busy={!!busy}
          close={() => {
            if (!busy) {
              open(undefined);
              fail("");
            }
          }}
        />
      )}
    </main>
  );
}
function App() {
  const location = useLocation();
  return session ? (
    <Routes key={location.pathname}>
      <Route path="/folder/:id" element={<Drive />} />
      <Route path="*" element={<Drive />} />
    </Routes>
  ) : (
    <Suspense fallback={<p>Загрузка…</p>}>
      <Auth />
    </Suspense>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
