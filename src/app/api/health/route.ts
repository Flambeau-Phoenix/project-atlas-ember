import { isPostgresConfigured, pingPostgres } from "@/db";

export const dynamic = "force-dynamic";

function body(workspaceOk: boolean, postgres: { configured: boolean; status: string }) {
  return {
    ok: workspaceOk,
    service: "ember-workspace",
    workspace: { status: workspaceOk ? "ok" : "degraded" },
    postgres,
  };
}

export async function GET() {
  const workspaceOk = true;

  if (!isPostgresConfigured()) {
    return Response.json(body(workspaceOk, { configured: false, status: "not_configured" }));
  }

  const status = await pingPostgres();
  if (status === "connected") {
    return Response.json(body(workspaceOk, { configured: true, status: "connected" }));
  }

  return Response.json(body(workspaceOk, { configured: true, status: "unavailable" }));
}