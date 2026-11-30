"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendComplaint } from "../../actions";

export function ComplaintForm({ rooms }: { rooms: { id: string; label: string }[] }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSending(true);
    setMessage(null);
    const result = await sendComplaint(new FormData(form));
    setSending(false);
    if ("error" in result) return setMessage({ tone: "error", text: result.error });
    form.reset();
    setMessage({ tone: "ok", text: "Keluhan terkirim ke pemilik dan pengelola kos." });
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="card space-y-4 p-5">
      {rooms.length > 1 ? (
        <div>
          <label htmlFor="renter_id" className="mb-1.5 block text-sm font-medium text-gray-800">Kamar</label>
          <select id="renter_id" name="renter_id" className="field">
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>{room.label}</option>
            ))}
          </select>
        </div>
      ) : (
        <>
          <input type="hidden" name="renter_id" value={rooms[0].id} />
          <p className="text-sm text-gray-600">Untuk {rooms[0].label}</p>
        </>
      )}
      <div>
        <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-gray-800">Judul keluhan</label>
        <input id="title" name="title" required minLength={3} maxLength={100} placeholder="Contoh: Keran kamar mandi bocor" className="field" />
      </div>
      <div>
        <label htmlFor="description" className="mb-1.5 block text-sm font-medium text-gray-800">Penjelasan</label>
        <textarea id="description" name="description" required minLength={5} maxLength={1000} rows={4} className="field resize-y" />
      </div>
      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`rounded-lg border p-3 text-sm font-medium ${message.tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-green-200 bg-green-50 text-green-800"}`}>
          {message.text}
        </p>
      )}
      <button type="submit" disabled={sending} className="btn btn-primary">
        {sending ? "Mengirim..." : "Kirim Keluhan"}
      </button>
    </form>
  );
}
