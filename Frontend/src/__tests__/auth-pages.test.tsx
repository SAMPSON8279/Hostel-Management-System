import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Login } from "@/Components/Login";
import { Signup } from "@/Components/Signup";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Login page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("signs in a student, stores session data, and navigates to /user/dashboard", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({
        id: "student-1",
        username: "Ananth Shetty",
        accessToken: "token-1",
        roles: ["ROLE_USER"],
      })
    );

    render(
      <MemoryRouter initialEntries={["/auth/signin"]}>
        <Routes>
          <Route path="/auth/signin" element={<Login />} />
          <Route path="/user/dashboard" element={<p>Student dashboard</p>} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Username"), "  Ananth Shetty  ");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("Student dashboard")).toBeInTheDocument();
    expect(localStorage.getItem("user")).toContain("token-1");
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/signin"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "Ananth Shetty",
          password: "password123",
        }),
      })
    );
  });

  it("routes admin accounts to /hostel-admin/management", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({
        id: "admin-1",
        accessToken: "admin-token",
        roles: ["ROLE_ADMIN"],
      })
    );

    render(
      <MemoryRouter initialEntries={["/auth/signin"]}>
        <Routes>
          <Route path="/auth/signin" element={<Login />} />
          <Route
            path="/hostel-admin/management"
            element={<p>Admin management</p>}
          />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Username"), "John Doe");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("Admin management")).toBeInTheDocument();
  });

  it("shows an error alert when sign-in fails", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({ message: "Invalid Password!" }, 401)
    );

    render(
      <MemoryRouter initialEntries={["/auth/signin"]}>
        <Routes>
          <Route path="/auth/signin" element={<Login />} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Username"), "Ananth Shetty");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid Password!"
    );
    expect(localStorage.getItem("user")).toBeNull();
  });
});

describe("Signup page", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("rejects an invalid student ID before sending sign-up", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Student ID"), "bad-id");
    await user.type(screen.getByLabelText("Username"), "New Student");
    await user.type(screen.getByLabelText("Email"), "student@example.org");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a valid student ID"
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects passwords shorter than 8 characters before sending sign-up", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Student ID"), "22300655");
    await user.type(screen.getByLabelText("Username"), "New Student");
    await user.type(screen.getByLabelText("Email"), "student@example.org");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Password must be at least 8 characters."
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers a valid 8-digit student ID and redirects to sign-in", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({ message: "User was registered successfully!" })
    );

    render(
      <MemoryRouter initialEntries={["/auth/signup"]}>
        <Routes>
          <Route path="/auth/signup" element={<Signup />} />
          <Route path="/auth/signin" element={<p>Sign-in page</p>} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Student ID"), "22300655");
    await user.type(screen.getByLabelText("Username"), "  New Student ");
    await user.type(screen.getByLabelText("Email"), " student@example.org ");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/signup"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          usn: "22300655",
          username: "New Student",
          email: "student@example.org",
          password: "password123",
        }),
      })
    );
  });

  it("displays duplicate registration errors from the server", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValue(
      response({ message: "Failed! That usn is already registered." }, 400)
    );

    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Student ID"), "NNM22CS001");
    await user.type(screen.getByLabelText("Username"), "Ananth");
    await user.type(screen.getByLabelText("Email"), "ananth@example.org");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Sign up" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed! That usn is already registered."
    );
  });
});
