import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import Layout from "@/Layout";
import Homepage from "@/Pages/Homepage";

function renderHomeWithRoles(roles?: string[]) {
  if (roles) {
    localStorage.setItem(
      "user",
      JSON.stringify({ accessToken: "test-token", roles })
    );
  }
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<Homepage />} />
        <Route path="/auth/signin" element={<p>Sign-in page</p>} />
        <Route path="/user/dashboard" element={<p>Student dashboard</p>} />
        <Route path="/hostel-admin/management" element={<p>Admin management</p>} />
        <Route path="/mess-admin/dashboard" element={<p>Mess dashboard</p>} />
        <Route path="/clean-admin/dashboard" element={<p>Cleaning dashboard</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("root redirect (/)", () => {
  it("redirects signed-out visitors from / to sign-in", async () => {
    renderHomeWithRoles();
    expect(await screen.findByText("Sign-in page")).toBeInTheDocument();
  });

  it("redirects students from / to /user/dashboard", async () => {
    renderHomeWithRoles(["ROLE_USER"]);
    expect(await screen.findByText("Student dashboard")).toBeInTheDocument();
  });

  it("redirects hostel admins from / to /hostel-admin/management", async () => {
    renderHomeWithRoles(["ROLE_USER", "ROLE_ADMIN"]);
    expect(await screen.findByText("Admin management")).toBeInTheDocument();
  });

  it("redirects mess and cleaning staff to their respective dashboards", async () => {
    const first = renderHomeWithRoles(["ROLE_MESS-ADMIN"]);
    expect(await screen.findByText("Mess dashboard")).toBeInTheDocument();
    first.unmount();

    renderHomeWithRoles(["ROLE_CLEAN-ADMIN"]);
    expect(await screen.findByText("Cleaning dashboard")).toBeInTheDocument();
  });
});

describe("application layout", () => {
  it("renders student portal navigation around student pages", () => {
    render(
      <MemoryRouter initialEntries={["/user/dashboard"]}>
        <Layout>
          <p>Dashboard content</p>
        </Layout>
      </MemoryRouter>
    );

    expect(screen.getByText("Dashboard content")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /notifications/i })
    ).toHaveAttribute("href", "/user/notifications");
    expect(screen.getAllByText("STUDENT VIEW").length).toBeGreaterThan(0);
  });

  it("renders admin portal navigation around admin pages", () => {
    render(
      <MemoryRouter initialEntries={["/hostel-admin/management"]}>
        <Layout>
          <p>Management content</p>
        </Layout>
      </MemoryRouter>
    );

    expect(screen.getByText("Management content")).toBeInTheDocument();
    expect(screen.getAllByText("ADMIN VIEW").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /^rooms$/i })).toHaveAttribute(
      "href",
      "/hostel-admin/rooms"
    );
    expect(
      screen.getByRole("link", { name: /admin management/i })
    ).toHaveAttribute("href", "/hostel-admin/management");
  });

  it("omits portal chrome on /auth routes", () => {
    render(
      <MemoryRouter initialEntries={["/auth/signin"]}>
        <Layout>
          <p>Auth form</p>
        </Layout>
      </MemoryRouter>
    );

    expect(screen.getByText("Auth form")).toBeInTheDocument();
    expect(screen.queryByText("STUDENT VIEW")).not.toBeInTheDocument();
    expect(screen.queryByText("ADMIN VIEW")).not.toBeInTheDocument();
    expect(screen.queryByText(/Hostel Portal/i)).not.toBeInTheDocument();
  });

  it("clears stored credentials and navigates to sign-in on logout", async () => {
    const user = userEvent.setup();
    localStorage.setItem("token", "legacy-token");
    localStorage.setItem("user", JSON.stringify({ id: "NNM22CS001" }));

    render(
      <MemoryRouter initialEntries={["/user/dashboard"]}>
        <Layout>
          <Routes>
            <Route path="/user/dashboard" element={<p>Student view</p>} />
            <Route path="/auth/signin" element={<p>Signed out</p>} />
          </Routes>
        </Layout>
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByText("Signed out")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });
});
