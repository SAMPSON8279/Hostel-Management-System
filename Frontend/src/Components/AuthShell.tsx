import type { ReactNode } from "react";

interface AuthShellProps {
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

/** The shared frame for the public sign-in and sign-up pages. */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f5f7fa] px-4 py-10">
      <div className="text-center">
        <p className="text-[22px] font-bold text-[#17365d]">Hostel Portal</p>
        <p className="text-sm text-[#5b6b77]">Manage your hostel stay.</p>
      </div>
      <div className="grid w-full max-w-[400px] gap-4 rounded-md border border-[#dde3ea] bg-white p-7">
        <div className="grid gap-1">
          <h1 className="text-[22px] font-bold text-[#263238]">{title}</h1>
          <p className="text-sm text-[#5b6b77]">{description}</p>
        </div>
        {children}
        <div className="text-center text-sm text-[#5b6b77]">{footer}</div>
      </div>
    </main>
  );
}