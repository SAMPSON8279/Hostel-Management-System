import { useState } from "react";
import { Navigate } from "react-router-dom";
import { apiFetch, readError } from "@/lib/adminApi";
import { getSignedInRoles, homePathFor } from "@/lib/landing";

type AudienceType = "all" | "block" | "room" | "role";

interface Preview {
  count: number;
  sample: string[];
}

const STAFF_ROLES = ["admin", "mess-admin", "clean-admin"] as const;

export default function Broadcast() {
  const roles = getSignedInRoles();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [audienceValue, setAudienceValue] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!roles?.includes("ROLE_ADMIN")) {
    return <Navigate to={roles ? homePathFor(roles) : "/auth/signin"} replace />;
  }

  const audience = {
    type: audienceType,
    ...(audienceType !== "all"
      ? {
          value:
            audienceType === "room"
              ? Number(audienceValue)
              : audienceValue.trim(),
        }
      : {}),
  };

  function changeAudienceType(value: AudienceType) {
    setAudienceType(value);
    setAudienceValue(value === "role" ? STAFF_ROLES[0] : "");
    setPreview(null);
    setError(null);
    setSuccess(null);
  }

  async function previewRecipients() {
    setBusy("preview");
    setError(null);
    setSuccess(null);
    try {
      const response = await apiFetch("/admin/notification/broadcast/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audience }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Could not preview recipients."));
      }
      const result = (await response.json()) as Preview;
      setPreview(result);
    } catch (requestError) {
      setPreview(null);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not preview recipients."
      );
    } finally {
      setBusy(null);
    }
  }

  async function sendBroadcast() {
    if (!preview) {
      return;
    }
    const recipientWord =
      audienceType === "role"
        ? preview.count === 1
          ? "recipient"
          : "recipients"
        : preview.count === 1
          ? "student"
          : "students";
    if (!window.confirm(`Send to ${preview.count} ${recipientWord}?`)) {
      return;
    }

    setBusy("send");
    setError(null);
    setSuccess(null);
    try {
      const response = await apiFetch("/admin/notification/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, message, audience }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Could not send the broadcast."));
      }
      const result = (await response.json()) as { sent: number };
      setSuccess(
        `Sent ${result.sent} ${result.sent === 1 ? "notification" : "notifications"}.`
      );
      setTitle("");
      setMessage("");
      setAudienceType("all");
      setAudienceValue("");
      setPreview(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not send the broadcast."
      );
    } finally {
      setBusy(null);
    }
  }

  const valueLabel =
    audienceType === "block"
      ? "Block"
      : audienceType === "room"
        ? "Room number"
        : "Staff role";

  return (
    <div className="min-h-full bg-[#f5f7fa] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6">
          <h1 className="text-[22px] font-bold text-[#263238]">Broadcast</h1>
          <p className="mt-1 text-sm text-[#5b6b77]">
            Send a plain-text notification to students or staff.
          </p>
        </header>

        <form
          className="grid gap-5 rounded-md border border-[#dde3ea] bg-white p-5 sm:p-7"
          onSubmit={(event) => {
            event.preventDefault();
            void sendBroadcast();
          }}
        >
          <div className="grid gap-2">
            <label htmlFor="broadcast-title" className="text-sm font-medium">
              Title
            </label>
            <input
              id="broadcast-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={100}
              required
              disabled={busy !== null}
              className="h-10 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            />
            <p className="text-right text-xs text-[#5b6b77]">
              {title.length}/100
            </p>
          </div>

          <div className="grid gap-2">
            <label htmlFor="broadcast-message" className="text-sm font-medium">
              Message
            </label>
            <textarea
              id="broadcast-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={1000}
              required
              disabled={busy !== null}
              rows={6}
              className="w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            />
            <p className="text-right text-xs text-[#5b6b77]">
              {message.length}/1000
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <label htmlFor="broadcast-audience" className="text-sm font-medium">
                Audience
              </label>
              <select
                id="broadcast-audience"
                value={audienceType}
                onChange={(event) =>
                  changeAudienceType(event.target.value as AudienceType)
                }
                disabled={busy !== null}
                className="h-10 rounded-md border border-input bg-white px-3 text-sm shadow-sm disabled:opacity-50"
              >
                <option value="all">All students</option>
                <option value="block">Block</option>
                <option value="room">Room</option>
                <option value="role">Staff role</option>
              </select>
            </div>
            {audienceType !== "all" && (
              <div className="grid gap-2">
                <label htmlFor="broadcast-audience-value" className="text-sm font-medium">
                  {valueLabel}
                </label>
                {audienceType === "role" ? (
                  <select
                    id="broadcast-audience-value"
                    value={audienceValue || STAFF_ROLES[0]}
                    onChange={(event) => {
                      setAudienceValue(event.target.value);
                      setPreview(null);
                    }}
                    disabled={busy !== null}
                    className="h-10 rounded-md border border-input bg-white px-3 text-sm shadow-sm disabled:opacity-50"
                  >
                    {STAFF_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="broadcast-audience-value"
                    type={audienceType === "room" ? "number" : "text"}
                    min={audienceType === "room" ? 1 : undefined}
                    value={audienceValue}
                    onChange={(event) => {
                      setAudienceValue(event.target.value);
                      setPreview(null);
                    }}
                    required
                    disabled={busy !== null}
                    className="h-10 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm disabled:opacity-50"
                  />
                )}
              </div>
            )}
          </div>

          {preview && (
            <div
              role="status"
              className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
            >
              <p className="font-semibold">{preview.count} recipients</p>
              <p className="mt-1">
                Sample: {preview.sample.join(", ")}
              </p>
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </p>
          )}
          {success && (
            <p
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {success}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={previewRecipients}
              disabled={busy !== null}
              className="h-10 rounded-md border border-[#17365d] px-4 text-sm font-medium text-[#17365d] hover:bg-[#eaf2f8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === "preview" ? "Loading recipients…" : "Preview Recipients"}
            </button>
            <button
              type="submit"
              disabled={
                busy !== null ||
                !preview ||
                !title.trim() ||
                !message.trim()
              }
              className="h-10 rounded-md bg-[#17365d] px-4 text-sm font-medium text-white hover:bg-[#122c4b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === "send" ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
