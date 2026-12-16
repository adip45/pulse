import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Workspace } from "@/components/workspace";
export const dynamic = "force-dynamic";
export default async function AppPage(){const session=await getSession();if(!session)redirect("/login");if(!session.gymId)redirect("/");return <Workspace session={session}/>}
