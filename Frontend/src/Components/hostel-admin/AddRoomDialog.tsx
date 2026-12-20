import { useState } from "react";
import { PlusCircle } from "lucide-react";
import { Button } from "@/Components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/Components/ui/dialog";
import { Input } from "@/Components/ui/input";
import { Label } from "@/Components/ui/label";
import { API_BASE_URL, authHeaders, readError } from "@/lib/adminApi";

// Must match ROOM_TYPES / MAX_ROOM_CAPACITY on the server.
const ROOM_TYPES = [
  "Single-Non-Ac",
  "Double-Non-Ac",
  "Single-AC",
  "Double-AC",
] as const;
const MAX_CAPACITY = 8;

const SELECT_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

interface AddRoomDialogProps {
  /** Called after the room exists, with a message to show the admin. */
  onCreated: (message: string) => void;
}

export default function AddRoomDialog({ onCreated }: AddRoomDialogProps) {
  const [open, setOpen] = useState(false);
  const [roomNumber, setRoomNumber] = useState("");
  const [block, setBlock] = useState("");
  const [type, setType] = useState<string>("Double-AC");
  const [capacity, setCapacity] = useState("2");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setRoomNumber("");
    setBlock("");
    setType("Double-AC");
    setCapacity("2");
    setError(null);
  }

  /** Mirrors the server-side rules so most mistakes are caught instantly. */
  function validate(): string | null {
    const number = Number(roomNumber);
    if (!roomNumber.trim() || !Number.isInteger(number) || number <= 0) {
      return "Enter the room number as a whole number, for example 305.";
    }
    if (!block.trim()) {
      return "Enter the block, for example A.";
    }
    const beds = Number(capacity);
    if (!capacity.trim() || !Number.isInteger(beds) || beds < 1 || beds > MAX_CAPACITY) {
      return `Capacity must be a whole number from 1 to ${MAX_CAPACITY}.`;
    }
    return null;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const blockName = block.trim().toUpperCase();
      const beds = Number(capacity);
      const res = await fetch(`${API_BASE_URL}/admin/room/createroom`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          id: Number(roomNumber),
          block: blockName,
          type,
          capacity: beds,
        }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "The room could not be added."));
      }
      setOpen(false);
      reset();
      onCreated(
        `Room ${Number(roomNumber)} added to block ${blockName} with ${beds} ${
          beds === 1 ? "bed" : "beds"
        }.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "The room could not be added.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="h-8 gap-1">
          <PlusCircle className="h-3.5 w-3.5" />
          <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
            Add Room
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add a room</DialogTitle>
            <DialogDescription>
              One bed is created for each place in the room, so students can
              book it straight away.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="add-room-number">Room number</Label>
              <Input
                id="add-room-number"
                inputMode="numeric"
                placeholder="e.g. 305"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="add-room-block">Block</Label>
              <Input
                id="add-room-block"
                placeholder="e.g. A"
                maxLength={3}
                value={block}
                onChange={(e) => setBlock(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="add-room-type">Room type</Label>
              <select
                id="add-room-type"
                className={SELECT_CLASS}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="add-room-capacity">Capacity (beds)</Label>
              <Input
                id="add-room-capacity"
                inputMode="numeric"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
            >
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Adding…" : "Add room"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}