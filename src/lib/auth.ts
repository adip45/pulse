import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users, gyms } from "@/db/schema";
import { eq } from "drizzle-orm";

const secret = () => { const value = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "development-only-change-this-secret-before-deploying"); if (!value || value.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters"); return new TextEncoder().encode(value); };
export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
export type Session = { userId: string; gymId: string | null; role: string; name: string; gymName: string | null };
export async function setSession(user: { id: string; gymId: string | null; role: string }) { const token = await new SignJWT({ gymId: user.gymId, role: user.role }).setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuedAt().setExpirationTime("7d").sign(secret()); (await cookies()).set("pulse_session", token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 }); }
export async function getSession(): Promise<Session | null> { try { const token = (await cookies()).get("pulse_session")?.value; if (!token) return null; const { payload } = await jwtVerify(token, secret()); if (!payload.sub) return null; const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1); if (!user) return null; let gymName: string | null = null; if (user.gymId) { const [gym] = await db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1); if (!gym || gym.status !== "active") return null; gymName = gym.name; } return { userId: user.id, gymId: user.gymId, role: user.role, name: user.name, gymName }; } catch { return null; } }
export async function requireGym(roles: string[] = ["owner", "manager", "staff", "trainer"]) { const session = await getSession(); if (!session?.gymId || !roles.includes(session.role)) return null; return session as Session & { gymId: string }; }
export const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });
export const forbidden = () => Response.json({ error: "Forbidden" }, { status: 403 });
