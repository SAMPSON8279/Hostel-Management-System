import { useState } from "react";

interface UserInfo {
  id: string;
  username: string;
}

/** The saved login. Only use on pages wrapped in <RequireRole>. */
export function useSession(): UserInfo {
  const [user] = useState<UserInfo>(() =>
    JSON.parse(localStorage.getItem("user") ?? "null")
  );
  return user;
}
