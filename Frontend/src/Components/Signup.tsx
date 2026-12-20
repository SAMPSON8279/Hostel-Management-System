import { Button } from "@/Components/ui/button";
import { Input } from "@/Components/ui/input";
import { Label } from "@/Components/ui/label";
import { ChangeEvent, FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Toaster, toast } from "sonner";
import { AuthShell } from "@/Components/AuthShell";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:8080";

// Mirrors the server rules: an 8-digit student ID (for example 22300655) or
// the older NNM22CS001 shape, and a password of at least 8 characters.
const STUDENT_ID_PATTERN = /^(?:\d{8}|NNM\d{2}[A-Z]{2}\d{3})$/;
const MIN_PASSWORD_LENGTH = 8;

function Signup() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    usn: "",
    username: "",
    email: "",
    password: "",
  });
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prevState) => ({
      ...prevState,
      [name]: value,
    }));
    if (errorMessage) {
      setErrorMessage("");
    }
  };

  const handleSignup = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const usn = formData.usn.trim();
    if (!STUDENT_ID_PATTERN.test(usn)) {
      setErrorMessage("Enter a valid student ID: 8 digits, for example 22300655.");
      return;
    }
    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          usn,
          username: formData.username.trim(),
          email: formData.email.trim(),
          password: formData.password,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.message || "Sign up failed. Please try again.");
      }

      toast.success("Account created. You can sign in now.");
      navigate("/auth/signin");
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Sign up failed. Please try again.";
      setErrorMessage(message);
      toast.error("Sign up failed", { description: message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AuthShell
        title="Create an account"
        description="Fill in your details to register as a student."
        footer={
          <>
            Have an account?{" "}
            <Link
              to="/auth/signin"
              className="font-semibold text-[#17365d] underline"
            >
              Sign in
            </Link>
          </>
        }
      >
        <form className="grid gap-4" onSubmit={handleSignup}>
          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="usn">Student ID</Label>
            <Input
              type="text"
              id="usn"
              name="usn"
              placeholder="e.g. 22300655"
              inputMode="numeric"
              autoComplete="off"
              value={formData.usn}
              onChange={handleChange}
              required
            />
          </div>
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
            <Label htmlFor="email">Email</Label>
            <Input
              type="email"
              id="email"
              name="email"
              autoComplete="email"
              value={formData.email}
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
              autoComplete="new-password"
              value={formData.password}
              onChange={handleChange}
              required
            />
            <p className="text-xs text-[#5b6b77]">
              At least {MIN_PASSWORD_LENGTH} characters.
            </p>
          </div>
          <Button
            className="w-full bg-[#17365d] hover:bg-[#122c4b]"
            type="submit"
            disabled={submitting}
          >
            {submitting ? "Creating account..." : "Sign up"}
          </Button>
        </form>
      </AuthShell>
      <Toaster position="top-center" />
    </>
  );
}
export { Signup };