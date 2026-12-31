import { portfolio } from "@/db/portfolio";

export const dynamic = "force-dynamic";
export const GET = (request: Request) => portfolio(request);
export const POST = (request: Request) => portfolio(request);
