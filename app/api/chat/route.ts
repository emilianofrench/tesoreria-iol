import { z } from "zod";
import { audit } from "@/lib/audit";
import { chat } from "@/lib/server/chat";
import { handle } from "@/lib/server/http";

const body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(40)
    .refine((m) => m[m.length - 1].role === "user", "El último mensaje tiene que ser del usuario"),
});

export const POST = handle(async (req: Request) => {
  const { messages } = body.parse(await req.json());
  const res = await chat(messages);
  await audit({ action: "status", params: { chat: messages[messages.length - 1].content }, response: { toolCalls: res.toolCalls }, reason: "chat (solo lectura)" });
  return res;
});
