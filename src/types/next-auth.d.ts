import type { RoleName } from "@/generated/prisma/enums";

// Fields are optional on purpose: guards.ts validates them at runtime with Zod instead of
// trusting the type system for data that comes out of a cookie.
declare module "next-auth" {
  interface User {
    role?: RoleName;
    sessionVersion?: number;
  }
  interface Session {
    user: {
      id?: string;
      role?: RoleName;
      sessionVersion?: number;
      name?: string | null;
      email?: string | null;
    };
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: RoleName;
    sv?: number;
  }
}
