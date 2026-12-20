import { Button } from "@/Components/ui/button";
import { Input } from "@/Components/ui/input";
import { Label } from "@/Components/ui/label";
import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Toaster, toast } from "sonner";
import { AuthShell } from "@/Components/AuthShell";
import { homePathFor } from "@/lib/landing";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:8080";

function Login() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ username: "", password: "" });
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prevState) => ({
      ...prevState,
      [name]: value,
    }));
    if (errorMessage) {
      setErrorMessage("");
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signin`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: formData.username.trim(),
          password: formData.password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data?.message || "Invalid username or password.");
      }

      localStorage.setItem("user", JSON.stringify(data));
      toast.success("Login was successful");
      navigate(homePathFor(data.roles));
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : "Username or password entered was incorrect.";
      setErrorMessage(msg);
      toast.warning("Sign in failed", {
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AuthShell
        title="Login"
        description="Enter your username and password to continue."
        footer={
          <>
            Don&apos;t have an account?{" "}
            <Link
              to="/auth/signup"
              className="font-semibold text-[#17365d] underline"
            >
              Sign up
            </Link>
          </>
        }
      >
        <form onSubmit={handleLogin} className="grid gap-4">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              type="text"
              id="username"
              name="username"
              autoComplete="username"
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              type="password"
              id="password"
              name="password"
              autoComplete="current-password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>
          <Button
            className="w-full bg-[#17365d] hover:bg-[#122c4b]"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Signing in..." : "Login"}
          </Button>
        </form>
      </AuthShell>
      <Toaster position="top-center" />
    </>
  );
}

export { Login };