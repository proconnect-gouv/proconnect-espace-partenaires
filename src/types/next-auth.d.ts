import "next-auth";

declare module "next-auth" {
  interface Session {
    error?: "RefreshTokenError";
    user?: {
      id: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
    };
    proConnectIdToken?: string | null;
  }

  interface User {
    id: string;
    email?: string | null;
    name?: string | null;
    image?: string | null;
  }
}
