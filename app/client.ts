import type { Change, Details, System } from "@/lib/governance/model";

function workspace() {
  const key = "strata.demo.v1";
  const current = localStorage.getItem(key);
  if (current) return current;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

async function request<T>(
  path = "",
  method = "GET",
  payload?: unknown,
): Promise<T> {
  const result = await fetch("/api/systems" + path, {
    method,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-Strata-Workspace": workspace(),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data)
    throw new Error(
      (data as { message?: string } | null)?.message ||
        "The register could not be reached. Please retry.",
    );
  return data as T;
}
export const listSystems = () => request<System[]>();
export const addSystem = (fields: Details) =>
  request<System>("", "POST", fields);
export const updateSystem = (system: System, change: Change) =>
  request<System>("/" + system.id, "PATCH", {
    version: system.version,
    change,
  });
