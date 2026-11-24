import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth/auth.config";
import {
  ROLE_HOME,
  ROLES,
  isProtectedPath,
  requiredRoleForPath,
  type RoleName,
} from "@/lib/rbac/permissions";

const { auth } = NextAuth(authConfig);

function roleFrom(value: unknown): RoleName | null {
  return (ROLES as readonly unknown[]).includes(value) ? (value as RoleName) : null;
}

/**
 * Optimistic routing only: it reads the signed JWT (no database) to send visitors to the
 * right place quickly. It is NOT a security boundary — every page, Server Action and Route
 * Handler re-checks the user against the database (see src/lib/rbac/guards.ts).
 */
export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const role = roleFrom(req.auth?.user?.role);

  if (!role) {
    if (isProtectedPath(pathname)) {
      const loginUrl = new URL("/login", req.nextUrl);
      loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname === "/" || pathname === "/dashboard") {
    return NextResponse.redirect(new URL(ROLE_HOME[role], req.nextUrl));
  }

  const requiredRole = requiredRoleForPath(pathname);
  if (requiredRole && requiredRole !== role) {
    return NextResponse.redirect(new URL(ROLE_HOME[role], req.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  // Skip API routes (they authorise themselves), Next.js internals and files with an extension.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
