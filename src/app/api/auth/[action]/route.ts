import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { gyms, users, gymSubscriptions, membershipPlans, notifications } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSession, hashPassword, setSession, verifyPassword } from "@/lib/auth";

const registration = z.object({ name: z.string().min(2), email: z.email(), password: z.string().min(8), gymName: z.string().min(2), phone: z.string().optional() });
const login = z.object({ email: z.email(), password: z.string().min(1) });
const attempts = new Map<string, { count: number; until: number }>();
function limited(key: string) { const now = Date.now(); const item = attempts.get(key); if (!item || item.until < now) { attempts.set(key, { count: 1, until: now + 900000 }); return false; } item.count++; return item.count > 20; }
export async function GET(_req: NextRequest, { params }: { params: Promise<{ action: string }> }) { if ((await params).action !== "me") return Response.json({ error: "Not found" }, { status: 404 }); return Response.json({ user: await getSession() }); }
export async function POST(req: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action === "logout") { const { cookies } = await import("next/headers"); (await cookies()).delete("pulse_session"); return Response.json({ ok: true }); }
  if (!["register", "login"].includes(action)) return Response.json({ error: "Not found" }, { status: 404 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local"; if (limited(ip + action)) return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  try {
    const body = await req.json();
    if (action === "login") { const input = login.parse(body); const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1); if (!user || !(await verifyPassword(input.password, user.passwordHash))) return Response.json({ error: "Invalid email or password" }, { status: 401 }); await setSession(user); return Response.json({ ok: true, role: user.role }); }
    const input = registration.parse(body); const email = input.email.toLowerCase(); const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1); if (existing.length) return Response.json({ error: "This email is already registered" }, { status: 409 });
    const passwordHash = await hashPassword(input.password);
    const user = await db.transaction(async tx => { const [gym] = await tx.insert(gyms).values({ name: input.gymName, slug: `gym-${crypto.randomUUID().slice(0, 12)}`, email, phone: input.phone }).returning(); const [owner] = await tx.insert(users).values({ gymId: gym.id, name: input.name, email, passwordHash, role: "owner" }).returning(); await tx.insert(gymSubscriptions).values({ gymId: gym.id, status: "trial", trialEndsAt: new Date(Date.now() + 14 * 86400000) }); await tx.insert(membershipPlans).values([{ gymId: gym.id, name: "Monthly", durationDays: 30, price: "1500.00", description: "Flexible monthly access" }, { gymId: gym.id, name: "Quarterly", durationDays: 90, price: "4000.00", description: "Three months of unlimited access" }, { gymId: gym.id, name: "Annual", durationDays: 365, price: "14000.00", description: "Best value for the whole year" }]); await tx.insert(notifications).values({ gymId: gym.id, title: "Welcome to your workspace", body: "Your gym is ready. Add your first member to get started.", type: "welcome" }); return owner; });
    await setSession(user); return Response.json({ ok: true }, { status: 201 });
  } catch (error) { if (error instanceof z.ZodError) return Response.json({ error: error.issues[0]?.message || "Invalid input" }, { status: 400 }); console.error("auth_request_failed", error); return Response.json({ error: "Unable to complete request" }, { status: 500 }); }
}
