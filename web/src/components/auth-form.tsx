"use client";
import { useState } from "react";
import { api } from "./api";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const r = await api<{ role: string }>(`/auth/${mode}`, "POST", f);
    if (!r.ok) return setMsg(r.data.error ?? "Failed");
    window.location.href = r.data.role === "student" ? "/dashboard" : "/staff";
  }
  const input = "w-full rounded border px-3 py-2";
  return (
    <form onSubmit={submit} className="mx-auto mt-24 flex max-w-sm flex-col gap-3 p-4">
      <h1 className="text-2xl font-semibold">{mode === "login" ? "Sign in" : "Create student account"}</h1>
      {mode === "register" && <input name="name" placeholder="Full name" required className={input} />}
      <input name="email" type="email" placeholder="Email" required className={input} />
      <input name="password" type="password" placeholder="Password (8+ characters)" required className={input} />
      <button className="rounded bg-blue-600 px-3 py-2 text-white">{mode === "login" ? "Sign in" : "Register"}</button>
      {msg && <p role="alert" className="text-red-600">{msg}</p>}
      <a className="text-sm underline" href={mode === "login" ? "/register" : "/login"}>
        {mode === "login" ? "Need an account? Register" : "Have an account? Sign in"}
      </a>
    </form>
  );
}
