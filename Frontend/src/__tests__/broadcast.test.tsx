import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Broadcast from "@/Pages/admin/hostel-admin/Broadcast";
import { SendNotification } from "@/Components/user/SendNotification";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function setSession(roles: string[], accessToken = "admin-token", id = "NNM22CS007") {
  localStorage.setItem(
    "user",
    JSON.stringify({ id, accessToken, roles })
  );
}

function renderBroadcast() {
  return render(
    <MemoryRouter initialEntries={["/hostel-admin/broadcast"]}>
      <Routes>
        <Route path="/hostel-admin/broadcast" element={<Broadcast />} />
        <Route path="/user/dashboard" element={<p>Student dashboard</p>} />
        <Route path="/mess-admin/dashboard" element={<p>Mess dashboard</p>} />
        <Route path="/auth/signin" element={<p>Sign-in page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Broadcast page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks students, non-admin staff, and signed-out visitors", async () => {
    const first = renderBroadcast();
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
    first.unmount();

    setSession(["ROLE_USER"], "student-token", "NNM22CS001");
    const second = renderBroadcast();
    expect(await screen.findByText("Student dashboard")).toBeInTheDocument();
    second.unmount();

    setSession(["ROLE_MESS-ADMIN"], "mess-token", "NNM22CS002");
    renderBroadcast();
    expect(await screen.findByText("Mess dashboard")).toBeInTheDocument();
  });

  it("shows character counters and reveals the audience value field when required", async () => {
    const user = userEvent.setup();
    setSession(["ROLE_ADMIN"]);
    renderBroadcast();

    expect(screen.getByText("0/100")).toBeInTheDocument();
    expect(screen.getByText("0/1000")).toBeInTheDocument();
    expect(screen.queryByLabelText("Block")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Title"), "Water Notice");
    await user.type(screen.getByLabelText("Message"), "Maintenance at 5pm");
    expect(screen.getByText("12/100")).toBeInTheDocument();
    expect(screen.getByText("18/1000")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Audience"), "block");
    expect(screen.getByLabelText("Block")).toHaveAttribute("type", "text");

    await user.selectOptions(screen.getByLabelText("Audience"), "room");
    expect(screen.getByLabelText("Room number")).toHaveAttribute("type", "number");

    await user.selectOptions(screen.getByLabelText("Audience"), "role");
    expect(screen.getByLabelText("Staff role")).toHaveValue("admin");

    await user.selectOptions(screen.getByLabelText("Audience"), "all");
    expect(screen.queryByLabelText("Staff role")).not.toBeInTheDocument();
  });

  it("displays preview count and sends only after confirmation", async () => {
    const user = userEvent.setup();
    setSession(["ROLE_ADMIN"]);

    const fetchMock = vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/admin/notification/broadcast/preview")) {
        return response({
          count: 28,
          sample: ["Ananth Shetty", "Abhi Kamath", "Abhishek", "Kartik", "Amit Sharma"],
        });
      }
      if (url.endsWith("/admin/notification/broadcast")) {
        return response({ sent: 28 }, 201);
      }
      return response({}, 404);
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    renderBroadcast();

    const sendButton = screen.getByRole("button", { name: "Send" });
    expect(sendButton).toBeDisabled();

    await user.type(screen.getByLabelText("Title"), "Curfew Reminder");
    await user.type(screen.getByLabelText("Message"), "Gates lock at 10 PM.");
    await user.click(screen.getByRole("button", { name: "Preview Recipients" }));

    expect(await screen.findByText("28 recipients")).toBeInTheDocument();
    expect(
      screen.getByText(/Sample: Ananth Shetty, Abhi Kamath, Abhishek, Kartik, Amit Sharma/)
    ).toBeInTheDocument();

    // First click: user cancels confirmation -> nothing sent.
    await user.click(sendButton);
    expect(confirmSpy).toHaveBeenCalledWith("Send to 28 students?");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second click: user confirms -> POST /admin/notification/broadcast is called.
    confirmSpy.mockReturnValueOnce(true);
    await user.click(sendButton);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/admin/notification/broadcast"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "x-access-token": "admin-token",
        }),
        body: JSON.stringify({
          title: "Curfew Reminder",
          message: "Gates lock at 10 PM.",
          audience: { type: "all" },
        }),
      })
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Sent 28 notifications."
    );
    expect(screen.getByLabelText("Title")).toHaveValue("");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("disables controls while sending and surfaces server errors", async () => {
    const user = userEvent.setup();
    setSession(["ROLE_ADMIN"]);

    let resolveSend: ((res: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/admin/notification/broadcast/preview")) {
        return response({ count: 2, sample: ["Ananth Shetty", "Abhi Kamath"] });
      }
      return new Promise<Response>((resolve) => {
        resolveSend = resolve;
      });
    });

    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderBroadcast();

    await user.selectOptions(screen.getByLabelText("Audience"), "block");
    await user.type(screen.getByLabelText("Block"), "a");
    await user.type(screen.getByLabelText("Title"), "Block A Check");
    await user.type(screen.getByLabelText("Message"), "Inspection at noon.");
    await user.click(screen.getByRole("button", { name: "Preview Recipients" }));
    await screen.findByText("2 recipients");

    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
    expect(screen.getByLabelText("Title")).toBeDisabled();
    expect(screen.getByLabelText("Message")).toBeDisabled();

    resolveSend?.(response({ error: "This audience has no recipients" }, 400));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This audience has no recipients"
    );
  });
});

describe("SendNotification dialog", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("sends single-user notifications via apiFetch with x-access-token", async () => {
    const user = userEvent.setup();
    setSession(["ROLE_ADMIN"], "admin-token", "NNM22CS007");
    vi.mocked(fetch).mockResolvedValue(
      response({ message: "Notification sent successfully" }, 201)
    );

    render(<SendNotification />);
    await user.click(screen.getByRole("button", { name: "Send Notification" }));

    await user.type(screen.getByLabelText("Reciepient's Id"), "NNM22CS001");
    await user.type(screen.getByLabelText("Title"), "Room Key");
    await user.type(screen.getByLabelText("Content"), "Pick up your key.");

    const submitButtons = screen.getAllByRole("button", {
      name: "Send Notification",
    });
    await user.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/notification/send"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
            "x-access-token": "admin-token",
          }),
          body: JSON.stringify({
            senderId: "NNM22CS007",
            recipientId: "NNM22CS001",
            title: "Room Key",
            message: "Pick up your key.",
          }),
        })
      )
    );
  });
});
