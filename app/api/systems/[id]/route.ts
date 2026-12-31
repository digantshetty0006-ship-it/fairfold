import { portfolio } from "@/db/portfolio";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return portfolio(request, (await params).id);
}
