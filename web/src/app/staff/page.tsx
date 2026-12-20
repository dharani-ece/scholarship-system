"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

type Sch = { id: number; name: string; category: string; status: string; deadline: string | null };

export default function Staff() {
  const [rows, setRows] = useState<Sch[]>([]);
  const load = () => api<Sch[]>("/scholarships").then((r) => (r.status === 401 ? (window.location.href = "/login") : setRows(r.data as unknown as Sch[])));
  useEffect(() => { load(); }, []);
  async function toggle(s: Sch) { await api(`/scholarships/${s.id}/status`, "PATCH", { status: s.status === "open" ? "closed" : "open" }); load(); }
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-3 text-xl font-semibold">Scholarships</h1>
      <table className="w-full text-left text-sm"><thead><tr><th>Name</th><th>Type</th><th>Deadline</th><th>Status</th></tr></thead>
        <tbody>{rows.map((s) => (
          <tr key={s.id} className="border-t"><td>{s.name}</td><td>{s.category}</td><td>{s.deadline ?? "-"}</td>
            <td><button className="underline" onClick={() => toggle(s)}>{s.status}</button></td></tr>))}</tbody></table>
    </main>
  );
}
