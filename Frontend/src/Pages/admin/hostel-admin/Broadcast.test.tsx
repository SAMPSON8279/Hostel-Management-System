import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Broadcast from "./Broadcast";

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response;
}

beforeEach(() => {
  const entries = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
      clear: () => entries.clear(),
    },
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Broadcast", () => {
  it("previews a role audience and sends the confirmed message to the API", async () => {
    localStorage.setItem("user", JSON.stringify({ accessToken: "admin-token" }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/admin/broadcast/options")) {
        return jsonResponse({
          blocks: ["North"],
          rooms: [{ id: 101, block: "North" }],
          roles: ["user", "mess-admin"],
        });
      }
      if (url.endsWith("/admin/broadcast/preview")) {
        return jsonResponse({
          recipientCount: 3,
          maxRecipients: 5000,
          exceedsLimit: false,
        });
      }
      if (url.endsWith("/admin/broadcast/send")) {
        return jsonResponse({ recipientCount: 3 });
      }
      throw new Error(`Unexpected request: ${url} ${init?.method || "GET"}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const user = userEvent.setup();
    render(<Broadcast />);

    await user.selectOptions(await screen.findByLabelText("Target group"), "role");
    await user.selectOptions(screen.getByLabelText("Role"), "mess-admin");
    await user.click(screen.getByRole("button", { name: "Preview audience" }));
    expect(await screen.findByText(/3 expected recipients/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Message"), "Dining hall closes early.");
    await user.click(screen.getByRole("button", { name: "Send broadcast" }));

    expect(window.confirm).toHaveBeenCalledWith(
      "Send this broadcast to 3 recipients?"
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/admin/broadcast/send"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({ "x-access-token": "admin-token" }),
          body: JSON.stringify({
            audience: { type: "role", role: "mess-admin" },
            message: "Dining hall closes early.",
          }),
        })
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Broadcast sent to 3 recipients."
    );
  });

  it("does not allow sending before a non-empty audience has been previewed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          blocks: ["North"],
          rooms: [{ id: 101, block: "North" }],
          roles: ["user"],
        })
      )
    );
    render(<Broadcast />);

    const sendButton = await screen.findByRole("button", {
      name: "Send broadcast",
    });
    expect(sendButton).toBeDisabled();
  });
});
