import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AddRoomDialog from "@/Components/hostel-admin/AddRoomDialog";
import ManageRoleDialog from "@/Components/hostel-admin/ManageRoleDialog";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AddRoomDialog", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    localStorage.setItem(
      "user",
      JSON.stringify({ accessToken: "admin-token" })
    );
  });

  it("validates room number, block, and capacity before submitting", async () => {
    const user = userEvent.setup();
    render(<AddRoomDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add room/i }));
    await user.click(screen.getByRole("button", { name: "Add room" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter the room number as a whole number"
    );

    await user.type(screen.getByLabelText("Room number"), "305");
    await user.click(screen.getByRole("button", { name: "Add room" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter the block, for example A."
    );

    await user.type(screen.getByLabelText("Block"), "b");
    const capacityInput = screen.getByLabelText("Capacity (beds)");
    await user.clear(capacityInput);
    await user.type(capacityInput, "9");
    await user.click(screen.getByRole("button", { name: "Add room" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Capacity must be a whole number from 1 to 8."
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("submits valid room details with auth token and calls onCreated", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    vi.mocked(fetch).mockResolvedValue(response({ id: 305 }, 201));
    render(<AddRoomDialog onCreated={onCreated} />);

    await user.click(screen.getByRole("button", { name: /add room/i }));
    await user.type(screen.getByLabelText("Room number"), "305");
    await user.type(screen.getByLabelText("Block"), "a");
    await user.selectOptions(screen.getByLabelText("Room type"), "Single-AC");
    const capacityInput = screen.getByLabelText("Capacity (beds)");
    await user.clear(capacityInput);
    await user.type(capacityInput, "1");
    await user.click(screen.getByRole("button", { name: "Add room" }));

    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith(
        "Room 305 added to block A with 1 bed."
      )
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/room/createroom"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "x-access-token": "admin-token",
        }),
        body: JSON.stringify({
          id: 305,
          block: "A",
          type: "Single-AC",
          capacity: 1,
        }),
      })
    );
  });

  it("shows server errors, closes on cancel, and resets when dismissed", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({ error: "Room number already exists" }, 400)
    );
    render(<AddRoomDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /add room/i }));
    await user.type(screen.getByLabelText("Room number"), "101");
    await user.type(screen.getByLabelText("Block"), "A");
    await user.click(screen.getByRole("button", { name: "Add room" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Room number already exists"
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add room/i }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add room/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Room number")).toHaveValue("");
  });
});

describe("ManageRoleDialog", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    localStorage.setItem(
      "user",
      JSON.stringify({ accessToken: "admin-token" })
    );
  });

  it("loads current holders and shows empty state when none hold the role", async () => {
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/admin/roles/mess-admin/users")) {
        return response([]);
      }
      return response({ users: [] });
    });

    render(
      <ManageRoleDialog
        role={{ name: "mess-admin", label: "Mess Administrator" }}
        onClose={vi.fn()}
        onChanged={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Current accounts (0)")
    ).toBeInTheDocument();
    expect(
      screen.getByText("No accounts hold this role yet.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Manage Mess Administrator" })
    ).toBeInTheDocument();
  });

  it("searches users, assigns a role, and removes a holder", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    let holders = [
      { id: "admin-1", username: "Hostel Admin", email: "admin@example.org" },
    ];
    const allUsers = [
      ...holders,
      { id: "NNM22CS001", username: "Ananth Shetty", email: "ananth@example.org" },
    ];

    const fetchMock = vi.mocked(fetch).mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/admin/roles/admin/users")) {
        return response(holders);
      }
      if (url.includes("/api/admin/allUsers")) {
        return response({ users: allUsers });
      }
      if (url.includes("/admin/roles/assign")) {
        const payload = JSON.parse(String(init?.body)) as { userId: string };
        const added = allUsers.find((u) => u.id === payload.userId);
        if (added) holders = [...holders, added];
        return response({ message: "Assigned" });
      }
      if (url.includes("/admin/roles/remove")) {
        const payload = JSON.parse(String(init?.body)) as { userId: string };
        holders = holders.filter((h) => h.id !== payload.userId);
        return response({ message: "Role removed" });
      }
      return response({}, 404);
    });

    render(
      <ManageRoleDialog
        role={{ name: "admin", label: "Hostel Administrator" }}
        onClose={vi.fn()}
        onChanged={onChanged}
      />
    );

    expect(await screen.findByText("Current accounts (1)")).toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText("Search by name, student number or email"),
      "ananth"
    );
    const addSection = screen.getByRole("heading", { name: "Add an account" }).closest("section");
    expect(addSection).not.toBeNull();
    await user.click(
      within(addSection as HTMLElement).getByRole("button", { name: "Add" })
    );

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Current accounts (2)")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/admin/roles/assign"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ userId: "NNM22CS001", role: "admin" }),
      })
    );

    const removeButtons = screen.getAllByRole("button", { name: "Remove" });
    await user.click(removeButtons[1]);

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Current accounts (1)")).toBeInTheDocument();
  });

  it("displays an error alert when removing a role fails", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/admin/roles/admin/users")) {
        return response([
          { id: "admin-1", username: "Hostel Admin", email: "admin@example.org" },
        ]);
      }
      if (url.includes("/api/admin/allUsers")) {
        return response({ users: [] });
      }
      if (url.includes("/admin/roles/remove")) {
        return response(
          { error: "There must always be at least one hostel administrator" },
          409
        );
      }
      return response({}, 404);
    });

    render(
      <ManageRoleDialog
        role={{ name: "admin", label: "Hostel Administrator" }}
        onClose={vi.fn()}
        onChanged={vi.fn()}
      />
    );

    await user.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "There must always be at least one hostel administrator"
    );
  });
});
