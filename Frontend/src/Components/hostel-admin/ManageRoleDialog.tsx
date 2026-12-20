import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/Components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/Components/ui/dialog";
import { Input } from "@/Components/ui/input";
import { API_BASE_URL, authHeaders, readError } from "@/lib/adminApi";

interface Account {
  id: string;
  username: string | null;
  email: string | null;
}

interface ManageRoleDialogProps {
  /** The role being managed, or null when the dialog is closed. */
  role: { name: string; label: string } | null;
  onClose: () => void;
  /** Called after an account is added or removed, so counts can refresh. */
  onChanged: () => void;
}

const MAX_RESULTS = 6;

function AccountRow({
  account,
  action,
  busy,
  onClick,
}: {
  account: Account;
  action: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-[#dde3ea] py-2 last:border-b-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-[#263238]">
          {account.username || account.id}
        </p>
        <p className="truncate text-xs text-[#5b6b77]">
          {account.id}
          {account.email ? ` · ${account.email}` : ""}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={onClick}
      >
        {action}
      </Button>
    </li>
  );
}

export default function ManageRoleDialog({
  role,
  onClose,
  onChanged,
}: ManageRoleDialogProps) {
  const [holders, setHolders] = useState<Account[]>([]);
  const [users, setUsers] = useState<Account[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (name: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const [holdersRes, usersRes] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/roles/${encodeURIComponent(name)}/users`, {
          headers: authHeaders(),
        }),
        fetch(`${API_BASE_URL}/api/admin/allUsers`, { headers: authHeaders() }),
      ]);
      if (!holdersRes.ok) {
        throw new Error(
          await readError(holdersRes, "Could not load the accounts for this role.")
        );
      }
      if (!usersRes.ok) {
        throw new Error(await readError(usersRes, "Could not load the user list."));
      }
      setHolders(await holdersRes.json());
      const body = await usersRes.json();
      setUsers(Array.isArray(body.users) ? body.users : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role) {
      setQuery("");
      setHolders([]);
      load(role.name);
    }
  }, [role, load]);

  async function change(account: Account, action: "assign" | "remove") {
    if (!role) return;
    setBusyId(account.id);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/roles/${action}`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ userId: account.id, role: role.name }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "The change was rejected."));
      }
      await load(role.name, true);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The change failed.");
    } finally {
      setBusyId(null);
    }
  }

  const matches = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return [];
    const holderIds = new Set(holders.map((h) => h.id));
    return users
      .filter((u) => !holderIds.has(u.id))
      .filter((u) =>
        [u.username, u.id, u.email].some((field) =>
          (field ?? "").toLowerCase().includes(text)
        )
      )
      .slice(0, MAX_RESULTS);
  }, [query, users, holders]);

  return (
    <Dialog
      open={role !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage {role?.label ?? "role"}</DialogTitle>
          <DialogDescription>
            Choose who holds this role. Changes apply the next time that person
            signs in.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {error}
          </p>
        )}

        <section className="grid gap-1">
          <h3 className="text-sm font-semibold text-[#263238]">
            Current accounts ({holders.length})
          </h3>
          {loading ? (
            <p className="py-3 text-sm text-[#5b6b77]">Loading…</p>
          ) : holders.length === 0 ? (
            <p className="py-3 text-sm text-[#5b6b77]">
              No accounts hold this role yet.
            </p>
          ) : (
            <ul className="max-h-48 overflow-y-auto">
              {holders.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  action="Remove"
                  busy={busyId === account.id}
                  onClick={() => change(account, "remove")}
                />
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-2">
          <h3 className="text-sm font-semibold text-[#263238]">Add an account</h3>
          <Input
            type="search"
            placeholder="Search by name, student number or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim() === "" ? (
            <p className="text-xs text-[#5b6b77]">
              Start typing to find an account.
            </p>
          ) : matches.length === 0 ? (
            <p className="text-sm text-[#5b6b77]">No matching accounts.</p>
          ) : (
            <ul>
              {matches.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  action="Add"
                  busy={busyId === account.id}
                  onClick={() => change(account, "assign")}
                />
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}