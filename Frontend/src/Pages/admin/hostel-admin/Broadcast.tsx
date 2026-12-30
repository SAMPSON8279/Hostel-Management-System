import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Megaphone, Users } from "lucide-react";
import { API_BASE_URL, authHeaders, readError } from "@/lib/adminApi";

type Audience =
  | { type: "all" }
  | { type: "block"; block: string }
  | { type: "room"; roomId: number }
  | { type: "role"; role: string };

interface RoomOption {
  id: number;
  block: string;
}

interface AudienceOptions {
  blocks: string[];
  rooms: RoomOption[];
  roles: string[];
}

interface AudiencePreview {
  recipientCount: number;
  maxRecipients: number;
  exceedsLimit: boolean;
}

const MAX_MESSAGE_LENGTH = 5000;

export default function Broadcast() {
  const [options, setOptions] = useState<AudienceOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [audienceType, setAudienceType] = useState<Audience["type"]>("all");
  const [block, setBlock] = useState("");
  const [roomId, setRoomId] = useState("");
  const [role, setRole] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [previewAudienceKey, setPreviewAudienceKey] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const audience = useMemo<Audience | null>(() => {
    if (audienceType === "all") return { type: "all" };
    if (audienceType === "block" && block) return { type: "block", block };
    if (audienceType === "room" && roomId) {
      return { type: "room", roomId: Number(roomId) };
    }
    if (audienceType === "role" && role) return { type: "role", role };
    return null;
  }, [audienceType, block, roomId, role]);
  const audienceKey = audience ? JSON.stringify(audience) : "";
  const previewIsCurrent =
    preview !== null && previewAudienceKey !== "" && previewAudienceKey === audienceKey;

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const res = await fetch(
          `${API_BASE_URL}/admin/broadcast/options`,
          { headers: authHeaders() }
        );
        if (!res.ok) {
          throw new Error(await readError(res, "Could not load audience options"));
        }
        const data = (await res.json()) as AudienceOptions;
        if (active) {
          setOptions(data);
          setBlock(data.blocks[0] || "");
          setRoomId(data.rooms[0] ? String(data.rooms[0].id) : "");
          setRole(data.roles[0] || "");
        }
      } catch (error) {
        if (active) {
          setOptionsError(
            error instanceof Error ? error.message : "Could not load audience options"
          );
        }
      }
    }
    loadOptions();
    return () => {
      active = false;
    };
  }, []);

  const previewAudience = async () => {
    if (!audience) {
      setFeedback({ type: "error", message: "Choose an audience target first." });
      return;
    }
    const selectedAudience = audience;
    setPreviewLoading(true);
    setPreview(null);
    setPreviewAudienceKey("");
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/broadcast/preview`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ audience: selectedAudience }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "Could not preview the audience"));
      }
      setPreview((await res.json()) as AudiencePreview);
      setPreviewAudienceKey(JSON.stringify(selectedAudience));
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Could not preview the audience",
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const sendBroadcast = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      setFeedback({ type: "error", message: "Enter a message before sending." });
      return;
    }
    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setFeedback({
        type: "error",
        message: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
      });
      return;
    }
    if (
      !audience ||
      !previewIsCurrent ||
      !preview ||
      preview.recipientCount === 0
    ) {
      setFeedback({
        type: "error",
        message: "Preview a non-empty audience before sending.",
      });
      return;
    }
    if (preview.exceedsLimit || preview.recipientCount > preview.maxRecipients) {
      setFeedback({
        type: "error",
        message: `A broadcast cannot exceed ${preview.maxRecipients.toLocaleString()} recipients.`,
      });
      return;
    }
    if (
      !window.confirm(
        `Send this broadcast to ${preview.recipientCount} recipient${preview.recipientCount === 1 ? "" : "s"}?`
      )
    ) {
      return;
    }

    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/broadcast/send`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ audience, message: trimmedMessage }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "Could not send the broadcast"));
      }
      const data = await res.json();
      setFeedback({
        type: "success",
        message: `Broadcast sent to ${data.recipientCount} recipient${data.recipientCount === 1 ? "" : "s"}.`,
      });
      setMessage("");
      setPreview(null);
      setPreviewAudienceKey("");
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Could not send the broadcast",
      });
    } finally {
      setSending(false);
    }
  };

  const changeAudienceType = (value: Audience["type"]) => {
    setAudienceType(value);
    setPreview(null);
    setPreviewAudienceKey("");
    setFeedback(null);
  };

  const selectClass =
    "mt-1 w-full rounded-md border border-[#dde3ea] bg-white px-3 py-2 text-sm text-[#263238] focus:border-[#17365d] focus:outline-none focus:ring-2 focus:ring-[#17365d]/15";

  return (
    <div className="min-h-full bg-[#f5f7fa] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#eaf2f8] text-[#17365d]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-[22px] font-bold text-[#263238]">Broadcast</h1>
              <p className="mt-0.5 text-sm text-[#5b6b77]">
                Send an announcement to students or a selected group.
              </p>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`mb-4 flex items-start gap-3 rounded-md border p-3 text-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <p className="font-medium">{feedback.message}</p>
          </div>
        )}

        <form
          onSubmit={sendBroadcast}
          className="space-y-5 rounded-md border border-[#dde3ea] bg-white p-4 sm:p-6"
        >
          <section aria-labelledby="audience-heading">
            <h2 id="audience-heading" className="text-[15px] font-semibold text-[#263238]">
              Audience
            </h2>
            {optionsError && (
              <p role="alert" className="mt-2 text-sm text-rose-700">
                {optionsError}
              </p>
            )}
            {!options && !optionsError && (
              <p className="mt-2 text-sm text-[#5b6b77]">Loading audience options…</p>
            )}
            {options && (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-[#44515c]">
                  Target group
                  <select
                    className={selectClass}
                    value={audienceType}
                    onChange={(event) =>
                      changeAudienceType(event.target.value as Audience["type"])
                    }
                  >
                    <option value="all">All students</option>
                    <option value="block">Students in a block</option>
                    <option value="room">Students in a room</option>
                    <option value="role">Students with a role</option>
                  </select>
                </label>
                {audienceType === "block" && (
                  <label className="text-sm font-medium text-[#44515c]">
                    Block
                    <select
                      className={selectClass}
                      value={block}
                      onChange={(event) => {
                        setBlock(event.target.value);
                        setPreview(null);
                        setPreviewAudienceKey("");
                      }}
                    >
                      <option value="">Select a block</option>
                      {options.blocks.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {audienceType === "room" && (
                  <label className="text-sm font-medium text-[#44515c]">
                    Room
                    <select
                      className={selectClass}
                      value={roomId}
                      onChange={(event) => {
                        setRoomId(event.target.value);
                        setPreview(null);
                        setPreviewAudienceKey("");
                      }}
                    >
                      <option value="">Select a room</option>
                      {options.rooms.map((item) => (
                        <option key={item.id} value={item.id}>
                          Room {item.id} · {item.block}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {audienceType === "role" && (
                  <label className="text-sm font-medium text-[#44515c]">
                    Role
                    <select
                      className={selectClass}
                      value={role}
                      onChange={(event) => {
                        setRole(event.target.value);
                        setPreview(null);
                        setPreviewAudienceKey("");
                      }}
                    >
                      <option value="">Select a role</option>
                      {options.roles.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={previewAudience}
                disabled={!options || !audience || previewLoading}
                className="rounded border border-[#17365d] bg-white px-3 py-2 text-sm font-medium text-[#17365d] hover:bg-[#eaf2f8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {previewLoading ? "Loading preview…" : "Preview audience"}
              </button>
              {previewIsCurrent && preview && (
                <p className="inline-flex items-center gap-2 text-sm font-medium text-[#263238]">
                  <Users className="h-4 w-4 text-[#5b6b77]" />
                  {preview.recipientCount.toLocaleString()} expected recipient
                  {preview.recipientCount === 1 ? "" : "s"}
                  {preview.exceedsLimit && (
                    <span className="text-rose-700">
                      (limit: {preview.maxRecipients.toLocaleString()})
                    </span>
                  )}
                </p>
              )}
            </div>
          </section>

          <section>
            <label
              htmlFor="broadcast-message"
              className="text-[15px] font-semibold text-[#263238]"
            >
              Message
            </label>
            <textarea
              id="broadcast-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              rows={7}
              required
              placeholder="Write your announcement for the selected audience…"
              className={`${selectClass} resize-y`}
            />
            <p className="mt-1 text-right text-xs text-[#5b6b77]">
              {message.length}/{MAX_MESSAGE_LENGTH}
            </p>
          </section>

          <div className="flex flex-col-reverse gap-3 border-t border-[#edf0f3] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#5b6b77]">
              Sending creates a notification in each recipient&apos;s inbox.
            </p>
            <button
              type="submit"
              disabled={
                sending ||
                !preview ||
                !previewIsCurrent ||
                preview.recipientCount === 0 ||
                preview.exceedsLimit ||
                !message.trim()
              }
              className="rounded border border-[#17365d] bg-[#17365d] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#122c4b] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? "Sending…" : "Send broadcast"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
