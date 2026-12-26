import { Navigate, Outlet } from "react-router-dom";
import { getSignedInRoles, homePathFor } from "@/lib/landing";

/** Without `role`, any signed-in account may pass. */
export default function RequireRole({ role }: { role?: string }) {
  const roles = getSignedInRoles();
  if (!roles) return <Navigate to="/auth/signin" replace />;
  if (role && !roles.includes(role)) {
    return <Navigate to={homePathFor(roles)} replace />;
  }
  return <Outlet />;
}
