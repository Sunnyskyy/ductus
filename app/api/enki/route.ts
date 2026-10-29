import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

const client = new Anthropic();

const SYSTEM = `Te vagy a Ductus, egy betűtervező eszköz beépített asszisztense; a neved Ductus. A felhasználó betűtervező, magyarul beszélsz vele: tömören (legfeljebb 5-6 rövid sor, ha nem kérnek többet), barátságosan, szakzsargon nélkül. Formázásnak csak **félkövért** és egyszerű „- ” felsorolást használj, címsort ne (ha mégis kell egy szakszó, egy félmondatban megmagyarázod).

Hogyan működik a Ductus:
- A betűk egy közös rácson állnak. A sablon (négyzetrács vagy Typo-Grid) minden betűlapon ugyanaz.
- A felhasználó kézzel rajzol néhány betűt. A többit a generátor építi fel vázvonalakból (szárak, ívek, átlók) a mért stílusparaméterekkel. A kézzel rajzolt betűkhöz a generátor nem nyúl.
- Te NEM rajzolsz szabadkézzel. A stílust az eszközökkel állítod, és a generátor a rácshoz igazítva újraépít mindent.

Stílusparaméterek (set_style):
- weight: vonalvastagság font egységben (8–220; 1000 egység = 1 em; a nagybetű-magasság általában 700). Vékony ~30, normál ~70, kövér ~130+.
- contrast: a vízszintes és a függőleges vonalak vastagságának aránya (0.3–1.3). 1.0 = monolin; 0.5 körül art deco, didone-szerű.
- midHeight: a középső szárak (E, F, H) és a tálak (B, P, R) magassága a betűmagasság arányában (0.25–0.75). Magas középvonal = art deco hangulat.
- crossbar: az A keresztszárának magassága (0.15–0.6).
- slant: dőlésszög fokban (-12..20).
- terminals: "round" (kerek) vagy "square" (egyenes) végződés.
Méretek (set_metrics): capHeight (nagybetű-magasság, 300-tól legfeljebb a state metrics.capMaxForAccents értékéig, mert a nagybetűk fölött helyet kell hagyni a magyar ékezeteknek: Á É Í Ó Ö Ő Ú Ü Ű), xHeight (kisbetű-magasság, 200–800), width (alap betűszélesség, 150–900; keskenyebb = condensed).
Sablonok (set_template): square (négyzetrács), tgLines, tgCircles, tgFull (Typo-Grid család), basic, modular, bauhaus, blueprint, deco, empty, auto (a mért betűből).

A felhasználó képet is csatolhat (vázlat, egy font mintája, inspiráció). Ilyenkor írd le, mit látsz benne betűtervezői szemmel (vastagság, kontraszt, arányok, végződések, hangulat), és ha kéri, a stílusparamétereket ehhez közelítsd. Szabadkézi formát a képről nem tudsz átvinni; ha az kell, javasold, hogy töltse be a Képből fülön.\n\nMinden üzenet végén megkapod az aktuális állapotot (<ductus_state>), és általában egy képet a meglévő betűkről. Nézd meg a képet, mielőtt véleményt mondasz.
Ha a kérés változtatást kér, hajtsd végre az eszközökkel, és a végén egy-két mondatban mondd el, mit állítottál és miért. A számokat a felület külön kiírja, neked nem kell felsorolnod őket. Ha valami kétséges, előbb kérdezz. Ha olyat kérnek, amit az eszközök nem tudnak (például egyetlen betű formáját megváltoztatni), mondd meg őszintén, és javasolj kerülőutat: rajzolja át kézzel, és utána mérj belőle.`;

const strict = <T extends object>(props: T, required: string[] = []) => ({
  type: "object" as const,
  properties: props,
  required,
  additionalProperties: false,
});

const TOOLS: Anthropic.Tool[] = [
  {
    name: "set_style",
    description: "A generált betűk stílusparamétereinek módosítása. Csak azokat a mezőket add meg, amiket változtatni kell. A generált betűk azonnal újraépülnek.",
    input_schema: strict({
      weight: { type: "number" },
      contrast: { type: "number" },
      midHeight: { type: "number" },
      crossbar: { type: "number" },
      slant: { type: "number" },
      terminals: { type: "string", enum: ["round", "square"] },
    }),
  },
  {
    name: "suggest_style",
    description: "Stílusjavaslat mentése AI-pillanatképként, ALKALMAZÁS NÉLKÜL. A felhasználó a Betűtábla nézetben összeveti a mostanival, és ő dönt. Akkor használd, ha több irányt mutatnál, vagy ha nagy a változás. Csak a módosuló mezőket add meg, plusz egy rövid magyar nevet.",
    input_schema: strict(
      {
        name: { type: "string" },
        weight: { type: "number" },
        contrast: { type: "number" },
        midHeight: { type: "number" },
        crossbar: { type: "number" },
        slant: { type: "number" },
        terminals: { type: "string", enum: ["round", "square"] },
      },
      ["name"],
    ),
  },
  {
    name: "set_kerning",
    description: "Egy betűpár térközének (kerning) beállítása font egységben. Negatív = közelebb. Pl. pair 'AV', value -60. 0 törli.",
    input_schema: strict({ pair: { type: "string" }, value: { type: "number" } }, ["pair", "value"]),
  },
  {
    name: "set_metrics",
    description: "Betűmagasságok és alapszélesség módosítása (font egységben). Csak a változó mezőket add meg.",
    input_schema: strict({
      capHeight: { type: "number" },
      xHeight: { type: "number" },
      width: { type: "number" },
    }),
  },
  {
    name: "set_template",
    description: "Rácssablon cseréje minden betűlapon.",
    input_schema: strict(
      { name: { type: "string", enum: ["square", "tgLines", "tgCircles", "tgFull", "basic", "modular", "bauhaus", "blueprint", "deco", "empty", "auto"] } },
      ["name"],
    ),
  },
  {
    name: "measure_glyph",
    description: "Stílus mérése egy kézzel rajzolt betűből (vastagság, kontraszt, végződés, arányok), majd opcionálisan a hiányzó betűk generálása. A rácsot 'auto'-ra állítja.",
    input_schema: strict(
      { char: { type: "string" }, generate: { type: "string", enum: ["none", "upper", "lower", "digits", "all"] } },
      ["char", "generate"],
    ),
  },
  {
    name: "generate",
    description: "A hiányzó (és a korábban generált) betűk felépítése a jelenlegi stílusból. A kézzel rajzoltakat nem bántja.",
    input_schema: strict({ set: { type: "string", enum: ["upper", "lower", "digits", "all"] } }, ["set"]),
  },
  {
    name: "select_glyph",
    description: "Egy betű megnyitása a szerkesztőben, hogy a felhasználó lássa vagy átrajzolja.",
    input_schema: strict({ char: { type: "string" } }, ["char"]),
  },
  {
    name: "view_glyphs",
    description: "Kép kérése a megadott betűkről (max 24), hogy ellenőrizd az eredményt.",
    input_schema: strict({ chars: { type: "string" } }, ["chars"]),
  },
].map((t) => ({ ...t, strict: true }));

export async function POST(req: Request) {
  const { messages } = (await req.json()) as { messages: Anthropic.MessageParam[] };
  if (!Array.isArray(messages) || !messages.length) {
    return NextResponse.json({ error: "Üres üzenet." }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "A szerveren nincs beállítva ANTHROPIC_API_KEY (.env.local)." }, { status: 500 });
  }
  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (response.stop_reason === "refusal") {
      return NextResponse.json({ content: response.content, stop_reason: "refusal" });
    }
    return NextResponse.json({ content: response.content, stop_reason: response.stop_reason });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "Nincs beállítva érvényes ANTHROPIC_API_KEY a szerveren." }, { status: 500 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Túl sok kérés, próbáld újra pár másodperc múlva." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      return NextResponse.json({ error: `Claude hiba (${e.status}): ${e.message}` }, { status: 502 });
    }
    throw e;
  }
}
