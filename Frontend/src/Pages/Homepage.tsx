import { Navigate } from "react-router-dom";
import { getSignedInRoles, homePathFor } from "@/lib/landing";

/**
 * "/" has no content of its own. Signed-out visitors go to the sign-in page;
 * everyone else goes to the page that matches their role.
 */
export default function Homepage() {
  const roles = getSignedInRoles();
  return <Navigate to={roles ? homePathFor(roles) : "/auth/signin"} replace />;
}