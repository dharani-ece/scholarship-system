"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

type Sch = { id: number; name: string; category: string; provider: string | null; amount: string; deadline: string | null; officialLink: string | null };
type Elig = { profileComplete: boolean; eligible: { item: Sch; score: number }[]; notEligible: { scholarship: Sch; failures: string[] }[] };

export default function Dashboard() {
  const [tab, setTab] = useState<"college" | "eligible" | "outside">("eligible");
  const [all, setAll] = useState<Sch[]>([]);
  const [el, setEl] = useState<Elig | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    api<Sch[]>("/scholarships").then((r) => (r.status === 401 ? (window.location.href = "/login") : setAll(r.data as unknown as Sch[])));
    api<Elig>("/eligible/me").then((r) => setEl(r.data as Elig));
  }, []);
  async function apply(id: number) {
    const r = await api("/applications", "POST", { scholarshipId: id });
    setMsg(r.ok ? "Application submitted" : (r.data.error ?? "Failed"));
  }
  const card = (s: Sch, extra?: React.ReactNode) => (
    <li key={s.id} className="rounded border p-3">
      <b>{s.name}</b> <span className="text-sm text-gray-500">{s.provider}</span>
      <div className="text-sm">Amount {s.amount} · Deadline {s.deadline ?? "none"}</div>
      {extra}
    </li>
  );
  return (
    <main className="mx-auto max-w-3xl p-4">
      <nav className="mb-4 flex gap-3"><a className="underline" href="/profile">Profile</a></nav>
      <div className="mb-4 flex gap-2">
        {(["college", "eligible", "outside"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded border px-3 py-1 ${tab === t ? "bg-blue-600 text-white" : ""}`}>
            {t === "college" ? "College approved" : t === "eligible" ? "Eligible for me" : "Outside"}
          </button>))}
      </div>
      {msg && <p role="status" className="mb-2">{msg}</p>}
      <ul className="flex flex-col gap-2">
        {tab === "college" && all.filter((s) => s.category === "college_approved").map((s) => card(s, <button className="mt-1 rounded border px-2" onClick={() => apply(s.id)}>Apply</button>))}
        {tab === "outside" && all.filter((s) => s.category === "outside").map((s) => card(s, s.officialLink && <a className="underline" href={s.officialLink} target="_blank" rel="noreferrer">Official site</a>))}
        {tab === "eligible" && (el && !el.profileComplete ? <p>Complete your <a className="underline" href="/profile">profile</a> to see matches.</p> : (
          <>
            {el?.eligible.map((e) => card(e.item, <span className="text-sm text-green-700">Fit {e.score}</span>))}
            {el?.notEligible.map((n) => card(n.scholarship, <ul className="list-disc pl-5 text-sm text-red-700">{n.failures.map((f) => <li key={f}>{f}</li>)}</ul>))}
          </>))}
      </ul>
    </main>
  );
}
