import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (token_hash && type) {
    if (type === "recovery") {
      const encodedTokenHash = encodeURIComponent(token_hash);
      return NextResponse.redirect(`${origin}/reset-password?token_hash=${encodedTokenHash}&type=${type}`);
    }

    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const { error } = await supabase.auth.verifyOtp({
      type: type as "signup" | "invite" | "magiclink" | "recovery" | "email_change" | "email",
      token_hash,
    });

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // PKCE flow (?code=...)
  if (code) {
    const encodedCode = encodeURIComponent(code);
    return NextResponse.redirect(`${origin}/reset-password?code=${encodedCode}`);
  }

  // Implicit flow (#access_token=...&type=recovery): servers cannot read URL hashes,
  // so return a tiny client bridge that forwards the hash to /reset-password cleanly.
  const bridgeHtml = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Vocab Speak — Redirecting...</title>
  </head>
  <body style="background:#0f0f1a;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <p style="font-size:14px;">রিডাইরেক্ট হচ্ছে...</p>
    <script>
      (function () {
        var hash = window.location.hash || "";
        if (hash.indexOf("type=recovery") !== -1) {
          window.location.replace("/reset-password" + hash);
          return;
        }
        if (hash.indexOf("access_token=") !== -1) {
          window.location.replace("/dashboard" + hash);
          return;
        }
        window.location.replace("/login?error=invalid_link");
      })();
    </script>
  </body>
</html>`;

  return new NextResponse(bridgeHtml, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}