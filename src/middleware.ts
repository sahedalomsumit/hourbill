import { NextResponse, type NextRequest } from "next/server";

/**
 * Appwrite sessions are opaque ciphertext, so the only way to verify one is to
 * ask the API. Doing that on every navigation would add a round trip to each
 * page and break when the browser is offline.
 *
 * Access is therefore enforced in two places instead:
 *   • `AppGuard` redirects as soon as the browser knows there is no session.
 *   • Every API route verifies a signed JWT before it touches any data.
 *
 * Nothing sensitive is server-rendered — pages are shells filled from
 * IndexedDB — so this keeps the workspace private without a network hop.
 */
export function middleware(_request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|icons|fonts|sw.js|manifest.webmanifest|robots.txt|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|ttf|woff2?)$).*)",
  ],
};
