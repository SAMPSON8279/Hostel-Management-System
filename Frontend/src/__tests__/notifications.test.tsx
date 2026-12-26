import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Notifications from "@/Pages/student/Notifications";
import NotificationInfo from "@/Components/user/NotificationInfo";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("student Notifications page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    localStorage.setItem(
      "user",
      JSON.stringify({
        id: "NNM22CS001",
        accessToken: "student-token",
        roles: ["ROLE_USER"],
      })
    );
  });

  it("displays newest notifications first, shows unread counts, and wraps long messages", async () => {
    const longToken = "https://hostel.example.org/" + "a".repeat(120);
    vi.mocked(fetch).mockResolvedValue(
      response({
        userNotifications: [
          {
            id: 1,
            title: "Older Notice",
            message: "Older message",
            senderId: "NNM22CS007",
            senderName: "John Doe",
            senderEmail: "john@example.com",
            isRead: true,
            createdAt: "2026-12-20T10:00:00.000Z",
          },
          {
            id: 2,
            title: "Block A Water Alert",
            message: `Maintenance notice: ${longToken}`,
            senderId: "NNM22CS007",
            senderName: "John Doe",
            senderEmail: "john@example.com",
            isRead: false,
            createdAt: "2026-12-26T12:00:00.000Z",
          },
        ],
      })
    );

    render(<Notifications />);

    const headings = await screen.findAllByRole("heading", { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      "Block A Water Alert",
      "Older Notice",
    ]);
    expect(screen.getByRole("button", { name: "All (2)" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Unread (1)" })
    ).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();

    const longParagraph = screen.getByText(`Maintenance notice: ${longToken}`);
    expect(longParagraph).toHaveClass("break-words");
    expect(longParagraph.closest(".flex-1")).toHaveClass("min-w-0");

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/notification/get/NNM22CS001"),
      expect.objectContaining({
        headers: { "x-access-token": "student-token" },
      })
    );
  });

  it("supports Mark as read, Mark all as read, and Delete via POST and updates unread count", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/notification/get/")) {
        return response({
          userNotifications: [
            {
              id: 10,
              title: "First Broadcast",
              message: "Message one",
              senderId: "NNM22CS007",
              senderName: "John Doe",
              senderEmail: "john@example.com",
              isRead: false,
              createdAt: "2026-12-26T12:00:00.000Z",
            },
            {
              id: 11,
              title: "Second Broadcast",
              message: "Message two",
              senderId: "NNM22CS007",
              senderName: "John Doe",
              senderEmail: "john@example.com",
              isRead: false,
              createdAt: "2026-12-26T11:00:00.000Z",
            },
          ],
        });
      }
      if (url.endsWith("/notification/markRead")) {
        return response({ message: "Notification marked as read" });
      }
      if (url.endsWith("/notification/markAllRead")) {
        return response({ message: "1 marked as read", count: 1 });
      }
      if (url.endsWith("/notification/delete")) {
        return response({ message: "Notification deleted successfully" });
      }
      return response({}, 404);
    });

    render(<Notifications />);

    expect(
      await screen.findByRole("button", { name: "Unread (2)" })
    ).toBeInTheDocument();

    const markButtons = screen.getAllByRole("button", { name: "Mark as read" });
    await user.click(markButtons[0]);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notification/markRead"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
            "x-access-token": "student-token",
          }),
          body: JSON.stringify({ id: 10 }),
        })
      )
    );
    expect(
      await screen.findByRole("button", { name: "Unread (1)" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notification/markAllRead"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ recipientId: "NNM22CS001" }),
        })
      )
    );
    expect(
      await screen.findByRole("button", { name: "Unread (0)" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Delete notification: First Broadcast",
      })
    );
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notification/delete"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ id: 10 }),
        })
      )
    );
    expect(screen.queryByText("First Broadcast")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All (1)" })).toBeInTheDocument();
  });
});

describe("NotificationInfo component", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    localStorage.setItem(
      "user",
      JSON.stringify({ id: "NNM22CS001", accessToken: "student-token" })
    );
  });

  it("uses POST requests for mark-read and delete actions", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValue(response({ message: "ok" }));

    render(
      <NotificationInfo
        id={42}
        title="Hostel Notice"
        createdAt="2026-12-26T12:00:00.000Z"
        isRead={false}
        senderName="John Doe"
        content="Check notice board."
      />
    );

    await user.click(screen.getByRole("button", { name: "Mark as read" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notification/markRead"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
            "x-access-token": "student-token",
          }),
          body: JSON.stringify({ id: 42 }),
        })
      )
    );

    await user.click(screen.getByRole("button", { name: "More" }));
    await user.click(await screen.findByText("Trash"));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/notification/delete"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ id: 42 }),
        })
      )
    );
  });
});
