"use client";

import { useRef, useState } from "react";
import { makeBackup, restoreBackup } from "@/lib/backup";

/** Download all progress as a file, or restore it from one (e.g. on a new phone). */
export default function BackupPanel() {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const download = () => {
    const b = makeBackup();
    if (!Object.keys(b.data).length) return setMsg({ ok: false, text: "There's nothing to back up yet. Time a solve or tick an algorithm first." });
    const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rulve-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ ok: true, text: "Backup downloaded. Keep the file somewhere safe, or open this page on your other device and restore it there." });
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setPending(await f.text());
    setMsg(null);
    if (file.current) file.current.value = "";
  };

  const restore = () => {
    if (!pending) return;
    const r = restoreBackup(pending);
    setPending(null);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: "Restored! Reloading…" });
    setTimeout(() => window.location.reload(), 600);
  };

  return (
    <div className="glass rounded-3xl p-6 md:p-8 md:flex md:items-start md:gap-10">
      <div className="md:flex-1">
        <h2 className="font-[family-name:var(--font-display)] text-xl md:text-2xl font-bold">Your progress</h2>
        <p className="mt-2 text-sm text-muted leading-relaxed max-w-[36rem]">
          Your times, sessions, learned algorithms and review schedule are saved in this browser only. Download a backup to keep them safe, or to move them to another phone
          or computer.
        </p>
      </div>
      <div className="mt-5 md:mt-0 md:w-[320px] shrink-0">
        {pending ? (
          <div className="rounded-2xl bg-[#ff3b5c]/10 ring-1 ring-[#ff3b5c]/40 p-3 text-sm">
            <p>This replaces all Rulve progress on this device with the backup. Continue?</p>
            <div className="flex gap-2 mt-3">
              <button className="btn btn-primary flex-1 py-2.5 text-sm" onClick={restore}>
                Yes, restore
              </button>
              <button className="btn btn-ghost flex-1 py-2.5 text-sm" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button className="btn btn-primary py-3 text-sm" onClick={download}>
              Download a backup
            </button>
            <button className="btn btn-ghost py-3 text-sm" onClick={() => file.current?.click()}>
              Restore from a backup…
            </button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        )}
        {msg && (
          <p className={`mt-3 text-xs leading-relaxed ${msg.ok ? "text-[#5ee39a]" : "text-[#ff8da1]"}`} role="status">
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}
