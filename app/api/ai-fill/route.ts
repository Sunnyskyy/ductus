import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

const client = new Anthropic();

// A régi „Rajzolja meg a többit” funkció: mintakép + leírás → JSON vonalak.
export async function POST(req: Request) {
  const { system, image, text } = (await req.json()) as { system: string; image: string; text: string };
  if (!system || !image || !text) return NextResponse.json({ error: "Hiányzó mező." }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "A szerveren nincs beállítva ANTHROPIC_API_KEY (.env.local)." }, { status: 500 });
  }
  try {
    const response = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      system,
      output_config: { effort: "medium" },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/png", data: image } },
            { type: "text", text },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal") return NextResponse.json({ error: "A kérést elutasította a modell." }, { status: 422 });
    const out = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return NextResponse.json({ text: out });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "Nincs beállítva érvényes ANTHROPIC_API_KEY a szerveren." }, { status: 500 });
    }
    if (e instanceof Anthropic.APIError) {
      return NextResponse.json({ error: `Claude hiba (${e.status}): ${e.message}` }, { status: 502 });
    }
    throw e;
  }
}
