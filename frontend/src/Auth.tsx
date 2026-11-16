import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Cloud,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import { motion } from "framer-motion";
import { api, message, save } from "./api";
import { Brand } from "./Brand";
export default function Auth() {
  const [signup, toggle] = useState(false),
    [visible, show] = useState(false),
    [error, setError] = useState("");
  const schema = z.object({
    email: z.string().trim().email("Введите корректную почту"),
    password: z.string().refine((v) => {
      const n = new TextEncoder().encode(v).length;
      return n >= 8 && n <= 72;
    }, "Пароль должен занимать от 8 до 72 байт"),
    full_name: signup
      ? z.string().trim().min(1, "Введите имя")
      : z.string().optional(),
  });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return (
    <main className="auth">
      <article>
        <Brand />
        <motion.form
          key={String(signup)}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit(async (values) => {
            setError("");
            try {
              if (signup) await api.post("/auth/register", values);
              const { email, password } = values;
              save((await api.post("/auth/login", { email, password })).data);
              location.replace("/");
            } catch (e) {
              setError(message(e));
            }
          })}
        >
          <h1>{signup ? "Создать аккаунт" : "С возвращением"}</h1>
          <p>
            {signup
              ? "Создайте своё облачное пространство."
              : "Войдите в своё облачное хранилище."}
          </p>
          {signup && (
            <label>
              Имя
              <div className="field">
                <UserRound />
                <input
                  autoComplete="name"
                  placeholder="Ваше имя"
                  {...register("full_name")}
                />
              </div>
              <small>{errors.full_name?.message}</small>
            </label>
          )}
          <label>
            Электронная почта
            <div className="field">
              <Mail />
              <input
                autoComplete="email"
                placeholder="name@example.com"
                {...register("email")}
              />
            </div>
            <small>{errors.email?.message}</small>
          </label>
          <label>
            Пароль
            <div className="field">
              <LockKeyhole />
              <input
                autoComplete={signup ? "new-password" : "current-password"}
                type={visible ? "text" : "password"}
                placeholder={signup ? "От 8 символов" : "Введите пароль"}
                {...register("password")}
              />
              <button
                type="button"
                aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <small>{errors.password?.message}</small>
          </label>
          <small role="alert">{error}</small>
          <button className="primary w-full mt-5" disabled={isSubmitting}>
            {isSubmitting
              ? "Подождите…"
              : signup
                ? "Зарегистрироваться"
                : "Войти"}{" "}
            <ArrowRight />
          </button>
          <footer>
            {signup ? "Уже есть аккаунт?" : "Нет аккаунта?"}{" "}
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                reset();
                show(false);
                toggle(!signup);
                setError("");
              }}
            >
              {signup ? "Войти" : "Зарегистрироваться"}
            </button>
          </footer>
        </motion.form>
        <p className="text-xs">© CloudBox</p>
      </article>
      <section className="scene">
        <div className="sun" />
        <div className="mist" />
        <div className="ridge" />
        <div className="ridge near" />
        <div className="caption">
          <Cloud size={44} />
          <h2>
            Ваши файлы.
            <br />
            Всегда под рукой.
          </h2>
          <div>Храните документы, фото и видео в одном месте.</div>
        </div>
      </section>
    </main>
  );
}
