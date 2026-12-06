import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, AlertCircle, Users, ArrowLeft } from "lucide-react";

interface Inmate {
  id: number | string;
  username: string;
  email?: string;
}

interface RoomItem {
  id: number | string;
  block: string;
  type: string;
  capacity: number;
  inmates: Inmate[];
  occupiedCount?: number;
  availableBeds?: number;
  status?: "Available" | "Partially occupied" | "Occupied";
}

type BedStatus = "Available" | "Occupied" | "Reserved";

interface BedItem {
  id: number;
  bedNumber: number;
  status: BedStatus;
  occupant: Inmate | null;
  label: string;
  selectable: boolean;
}

type BookingStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";

interface BookingItem {
  reference: string;
  bedLabel: string | null;
  roomLabel: string | null;
  bedNumber: number | null;
  status: BookingStatus;
  createdAt: string;
}

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:8080";

const BOOKING_BADGE: Record<BookingStatus, string> = {
  Approved: "bg-emerald-100/80 text-emerald-800",
  Pending: "bg-amber-100/80 text-amber-800",
  Rejected: "bg-rose-100/80 text-rose-800",
  Cancelled: "bg-slate-100 text-slate-600",
};

function formatBookingDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function BookBed() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedRoomId = searchParams.get("roomId");

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [beds, setBeds] = useState<BedItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [bedsLoading, setBedsLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [selectedBlock, setSelectedBlock] = useState<string>("ALL");
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    preselectedRoomId || ""
  );
  const [selectedBedNumber, setSelectedBedNumber] = useState<number | null>(
    null
  );
  const [studentId, setStudentId] = useState<string>(() => {
    try {
      const raw = localStorage.getItem("user");
      if (!raw) return "";
      const parsed = JSON.parse(raw);
      return parsed?.id ? String(parsed.id) : "";
    } catch {
      return "";
    }
  });
  const [academicYear, setAcademicYear] = useState<string>("2026/2027");
  const [semester, setSemester] = useState<string>("First Semester");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/room`);
      if (!res.ok) throw new Error("Failed to load rooms");
      const data: RoomItem[] = await res.json();

      const normalized = data.map((room) => {
        const inmates = Array.isArray(room.inmates) ? room.inmates : [];
        const capacity = Number(room.capacity) || 0;
        const occupiedCount =
          typeof room.occupiedCount === "number"
            ? room.occupiedCount
            : inmates.length;
        const availableBeds =
          typeof room.availableBeds === "number"
            ? room.availableBeds
            : Math.max(capacity - occupiedCount, 0);

        return { ...room, inmates, capacity, occupiedCount, availableBeds };
      });

      setRooms(normalized);

      if (preselectedRoomId) {
        setSelectedRoomId(String(preselectedRoomId));
      } else if (normalized.length > 0) {
        const firstOpen =
          normalized.find((r) => (r.availableBeds ?? 0) > 0) || normalized[0];
        setSelectedRoomId(
          (currentRoomId) => currentRoomId || String(firstOpen.id)
        );
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not load rooms from server.",
      });
    } finally {
      setLoading(false);
    }
  }, [preselectedRoomId]);

  const fetchBookings = useCallback(async () => {
    if (!studentId.trim()) {
      setBookings([]);
      return;
    }
    try {
      const res = await fetch(
        `${API_BASE_URL}/booking/user/${studentId.trim()}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setBookings(Array.isArray(data) ? data : []);
    } catch {
      // The bookings table is secondary; a failure here must not block booking.
    }
  }, [studentId]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const blockOptions = useMemo(() => {
    return Array.from(new Set(rooms.map((r) => r.block).filter(Boolean))).sort();
  }, [rooms]);

  const availableRooms = useMemo(() => {
    return rooms.filter((room) => {
      const matchesBlock =
        selectedBlock === "ALL" || room.block === selectedBlock;
      return matchesBlock && (room.availableBeds ?? 0) > 0;
    });
  }, [rooms, selectedBlock]);

  const activeRoom = useMemo(() => {
    return (
      rooms.find((r) => String(r.id) === String(selectedRoomId)) ||
      availableRooms[0] ||
      null
    );
  }, [rooms, selectedRoomId, availableRooms]);

  // Bed state comes from the server, which knows about reservations. Deriving
  // it from the occupants array (as this screen used to) cannot tell a
  // reserved bed from a free one.
  useEffect(() => {
    let isMounted = true;
    if (!activeRoom) {
      setBeds([]);
      setSelectedBedNumber(null);
      return;
    }

    async function loadBeds(roomId: string) {
      try {
        setBedsLoading(true);
        const res = await fetch(`${API_BASE_URL}/room/beds/${roomId}`);
        if (!res.ok) throw new Error("Failed to load beds");
        const data = await res.json();
        const list: BedItem[] = Array.isArray(data?.beds) ? data.beds : [];
        if (!isMounted) return;
        setBeds(list);
        const firstFree = list.find((bed) => bed.selectable);
        setSelectedBedNumber(firstFree ? firstFree.bedNumber : null);
      } catch {
        if (isMounted) {
          setBeds([]);
          setSelectedBedNumber(null);
        }
      } finally {
        if (isMounted) setBedsLoading(false);
      }
    }

    loadBeds(String(activeRoom.id));
    return () => {
      isMounted = false;
    };
  }, [activeRoom]);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!activeRoom) {
      setFeedback({
        type: "error",
        message: "Please select a room with available beds.",
      });
      return;
    }

    if (!studentId.trim()) {
      setFeedback({
        type: "error",
        message:
          "Please enter your Student ID (for example, NNM22CS049) to book a bed.",
      });
      return;
    }

    if (!selectedBedNumber) {
      setFeedback({
        type: "error",
        message:
          "Please select a free bed. Occupied and reserved beds cannot be selected.",
      });
      return;
    }

    if ((activeRoom.availableBeds ?? 0) <= 0) {
      setFeedback({
        type: "error",
        message: "This room is already full. Please choose another room.",
      });
      return;
    }

    try {
      setSubmitting(true);
      const response = await fetch(`${API_BASE_URL}/room/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: Number(activeRoom.id),
          userId: studentId.trim(),
          bedNumber: selectedBedNumber,
          academicYear,
          semester,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to book bed.");
      }

      setFeedback({
        type: "success",
        message: `Bed ${selectedBedNumber} in Room ${activeRoom.block}-${activeRoom.id} has been booked for ${studentId.trim()} (${semester}, ${academicYear}).`,
      });

      await Promise.all([fetchRooms(), fetchBookings()]);
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Unable to complete booking.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const bedTileClasses = (bed: BedItem) => {
    if (bed.status === "Occupied" || bed.status === "Reserved") {
      return "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500";
    }
    if (selectedBedNumber === bed.bedNumber) {
      return "border-2 border-[#122e56] bg-blue-50/60 text-slate-900";
    }
    return "border border-slate-200 bg-white text-slate-900 hover:border-slate-300";
  };

  const bedStateLabel = (bed: BedItem) => {
    if (bed.status === "Occupied") return "Occupied";
    if (bed.status === "Reserved") return "Reserved";
    return selectedBedNumber === bed.bedNumber ? "Selected" : "Available";
  };

  return (
    <div className="min-h-screen bg-slate-50/70 p-6 md:p-8">
      {/* Top Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate("/user/rooms")}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Rooms
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Book a Bed
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Choose a room, pick a free bed and submit a booking request.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <div className="flex-1">
            <p className="font-medium">{feedback.message}</p>
            {feedback.type === "success" && (
              <button
                type="button"
                onClick={() => navigate("/user/rooms")}
                className="mt-2 inline-flex items-center text-xs font-semibold underline"
              >
                View updated room occupants →
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading available rooms...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* 1. Choose a room */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">
                  1. Choose a room
                </h2>

                <select
                  value={selectedBlock}
                  onChange={(e) => setSelectedBlock(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#122e56] focus:outline-none"
                >
                  <option value="ALL">All blocks</option>
                  {blockOptions.map((block) => (
                    <option key={block} value={block}>
                      Block {block}
                    </option>
                  ))}
                </select>
              </div>

              {availableRooms.length === 0 ? (
                <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No open beds found in this block. Try selecting &ldquo;All
                  blocks&rdquo;.
                </div>
              ) : (
                <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {availableRooms.map((room) => {
                    const isSelected =
                      activeRoom && String(activeRoom.id) === String(room.id);

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => {
                          setSelectedRoomId(String(room.id));
                          setFeedback(null);
                        }}
                        className={`block w-full rounded-xl p-4 text-left transition-all ${
                          isSelected
                            ? "border-2 border-[#122e56] bg-blue-50/30 shadow-sm"
                            : "border border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <p className="text-sm font-semibold text-slate-900">
                          Room {room.block}-{room.id}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Block {room.block} · {room.type} ·{" "}
                          {room.availableBeds} bed(s) free
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Select a bed */}
            <form
              onSubmit={handleConfirmBooking}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-semibold text-slate-900">
                {activeRoom
                  ? `2. Select a bed in Room ${activeRoom.block}-${activeRoom.id}`
                  : "2. Select a bed"}
              </h2>

              {!activeRoom ? (
                <p className="mt-3 text-xs text-slate-500">
                  Select a room on the left to see its beds.
                </p>
              ) : bedsLoading ? (
                <p className="mt-4 text-xs text-slate-500">Loading beds...</p>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {beds.map((bed) => (
                      <button
                        key={bed.id}
                        type="button"
                        disabled={!bed.selectable}
                        onClick={() => setSelectedBedNumber(bed.bedNumber)}
                        title={
                          bed.occupant
                            ? `Occupied by ${bed.occupant.username}`
                            : undefined
                        }
                        className={`rounded-xl px-3 py-4 text-center transition-all ${bedTileClasses(
                          bed
                        )}`}
                      >
                        <p className="text-sm font-semibold">
                          Bed {bed.bedNumber}
                        </p>
                        <p className="mt-0.5 text-xs opacity-80">
                          {bedStateLabel(bed)}
                        </p>
                      </button>
                    ))}
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    {selectedBedNumber
                      ? `Selected: Bed ${selectedBedNumber} · `
                      : ""}
                    Occupied and reserved beds cannot be selected.
                  </p>
                </>
              )}

              {activeRoom && (
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Room Type</span>
                    <span className="font-medium text-slate-800">
                      {activeRoom.type}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Hostel Fee</span>
                    <span className="font-semibold text-slate-900">
                      GH₵ 2,400.00
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Student ID / USN
                    </label>
                    <input
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="e.g. NNM22CS049"
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-xs text-slate-800 focus:border-[#122e56] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Tip: Unassigned seeded IDs include NNM22CS049,
                      NNM22CS091, NNM22CS030.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Academic Year
                      </label>
                      <select
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-[#122e56] focus:outline-none"
                      >
                        <option value="2026/2027">2026/2027</option>
                        <option value="2027/2028">2027/2028</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Semester
                      </label>
                      <select
                        value={semester}
                        onChange={(e) => setSemester(e.target.value)}
                        className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-[#122e56] focus:outline-none"
                      >
                        <option value="First Semester">First Semester</option>
                        <option value="Second Semester">Second Semester</option>
                      </select>
                    </div>
                  </div>

                  {activeRoom.inmates.length > 0 && (
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                        <Users className="h-3.5 w-3.5 text-slate-500" />
                        Current Roommates ({activeRoom.inmates.length})
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {activeRoom.inmates.map((m) => m.username).join(", ")}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  !activeRoom ||
                  !selectedBedNumber ||
                  (activeRoom.availableBeds ?? 0) === 0
                }
                className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-[#122e56] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0d2240] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {submitting ? "Submitting..." : "Submit booking request"}
              </button>
            </form>
          </div>

          {/* My bookings */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              My bookings
            </h2>

            {bookings.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No booking requests yet for this student.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2.5 pr-4 font-medium">Reference</th>
                      <th className="pb-2.5 pr-4 font-medium">Room and bed</th>
                      <th className="pb-2.5 pr-4 font-medium">Date</th>
                      <th className="pb-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr
                        key={b.reference}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-3 pr-4 font-medium text-slate-800">
                          {b.reference}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {b.bedLabel ||
                            (b.roomLabel && b.bedNumber
                              ? `${b.roomLabel}, Bed ${b.bedNumber}`
                              : "—")}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {formatBookingDate(b.createdAt)}
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-flex shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                              BOOKING_BADGE[b.status] ||
                              "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
