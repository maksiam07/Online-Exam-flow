import type { NextAuthConfig } from "next-auth";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * Provider-free Auth.js config. The proxy imports only this file so it stays small and
 * never loads Prisma or argon2. The full config (with the Credentials provider) is in auth.ts.
 *
 * The JWT carries identity only (user id, role, sessionVersion). Every protected request
 * re-reads the user from the database (see rbac/guards.ts), so the token is never the
 * final word on authorisation.
 */
export const authConfig = {
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.sv = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.role = token.role;
      session.user.sessionVersion = token.sv;
      return session;
    },
  },
} satisfies NextAuthConfig;
