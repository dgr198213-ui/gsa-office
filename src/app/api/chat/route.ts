import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { SYSTEM_PROMPT } from "@/agent/system-prompt";
import { tools } from "@/adapters/aisdk";

export const maxDuration = 60;

export async function POST(req: Request) {
  // TODO(auth): verificar sesión de Supabase aquí antes de llamar al modelo
  // TODO(rate-limit): limitar por usuario
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    model: process.env.AGENT_MODEL ?? "anthropic/claude-sonnet-4.5",
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools,
    stopWhen: stepCountIs(5),
    temperature: 0,
    // TODO(log): onFinish -> guardar consulta + reglas citadas en tabla consultas_log
  });

  return result.toUIMessageStreamResponse();
}
