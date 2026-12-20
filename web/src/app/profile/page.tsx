"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

type Meta = { departments: string[]; categories: string[]; genders: string[] };

export default function Profile() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [p, setP] = useState<Record<string, string | number | null>>({});
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api<Meta>("/meta").then((r) => setMeta(r.data as Meta));
    api<Record<string, string | number | null>>("/students/me").then((r) => r.ok && setP(r.data));
  }, []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const r = await api("/students/me", "PUT", {
      rollNo: f.rollNo || undefined, department: f.department, year: Number(f.year), marksPercent: Number(f.marksPercent),
      familyIncome: Number(f.familyIncome), category: f.category, gender: f.gender,
    });
    setMsg(r.ok ? "Saved. Your matches were refreshed." : (r.data.error ?? "Failed"));
  }
  const input = "rounded border px-3 py-2 w-full";
  const sel = (name: string, opts: string[] = []) => (
    <select name={name} defaultValue={(p[name] as string) ?? ""} key={`${name}-${p[name]}`} required className={input}>
      <option value="" disabled>{name}</option>{opts.map((o) => <option key={o}>{o}</option>)}
    </select>);
  return (
    <form onSubmit={save} className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <h1 className="text-xl font-semibold">My profile</h1>
      <input name="rollNo" placeholder="Roll number" defaultValue={(p.rollNo as string) ?? ""} key={`r-${p.rollNo}`} className={input} />
      {sel("department", meta?.departments)}
      <input name="year" type="number" min={1} max={6} placeholder="Year" required defaultValue={(p.year as number) ?? ""} key={`y-${p.year}`} className={input} />
      <input name="marksPercent" type="number" step="0.01" min={0} max={100} placeholder="Marks %" required defaultValue={(p.marksPercent as string) ?? ""} key={`m-${p.marksPercent}`} className={input} />
      <input name="familyIncome" type="number" min={0} placeholder="Family income" required defaultValue={(p.familyIncome as string) ?? ""} key={`i-${p.familyIncome}`} className={input} />
      {sel("category", meta?.categories)}
      {sel("gender", meta?.genders)}
      <button className="rounded bg-blue-600 px-3 py-2 text-white">Save</button>
      {msg && <p role="status">{msg}</p>}
      <a className="underline" href="/dashboard">Back to dashboard</a>
    </form>
  );
}
