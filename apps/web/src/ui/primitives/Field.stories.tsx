import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Field, FieldErrorLookScope, type FieldErrorLook } from "./Field";
import { Input, Textarea } from "./Input";
import { Select } from "./Select";

/* Label, control, error and hint, with the ids and aria-describedby wired. */
const meta = {
  title: "Primitives/Field",
  component: Field,
  args: { label: "Machine name", hint: "How this machine shows in the room.", children: <Input defaultValue="Office iMac" /> },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};
export const WithError: Story = { args: { label: "Room address", error: "That does not look like an address.", hint: "Copy it from the room's pairing screen.", children: <Input defaultValue="sidevoice:/room" invalid /> } };
/** A field's own error under its control, what was raw about it closed behind Details: in the look the toolbar's "Field
 *  errors" switch picks (A, text, by default). */
export const WithErrorDetails: Story = { name: "With error and Details", args: { label: "API key", error: "The provider didn't accept the key.", errorDetails: "401 invalid_api_key", hint: undefined, children: <Input defaultValue="sk-…" invalid /> } };
export const WithAside: Story = { args: { label: "Interface language", aside: "(optional)", hint: undefined, children: <Select defaultValue="en" options={[{ value: "en", label: "English" }, { value: "es", label: "Español" }]} /> } };

function Inputs() {
  const [text, setText] = useState("Three rows to start with.\nIt grows as you type, up to ten, then scrolls.");
  return (
    <div className="catalogue-stack">
      <Field label="Medium input"><Input placeholder="Placeholder" /></Field>
      <Field label="Small input"><Input size="sm" placeholder="Small" /></Field>
      <Field label="Invalid"><Input invalid defaultValue="Not valid" /></Field>
      <Field label="Disabled"><Input disabled defaultValue="Can't edit" /></Field>
      <Field label="Textarea (grows from 3 to 10 rows)"><Textarea value={text} onChange={(event) => setText(event.target.value)} /></Field>
      <Field label="Invalid textarea"><Textarea invalid defaultValue="Too short" minRows={2} /></Field>
    </div>
  );
}
export const InputsAndTextarea: Story = { name: "Input and Textarea", render: () => <Inputs /> };

/* ----- The open field-error decision (V8, operator 2026-12-01): A, today, the sentence as text under the control with
 * Details after it; B, a compact danger inline Alert right under the control, the sentence its body and Details inside it;
 * C (V8b), A's text for an error with nothing raw about it and B's box for one with Details, their toggle quiet at the end of
 * the sentence's first line and their small sunken panel under it. The toolbar's "Field errors" switch puts every field of the
 * catalogue in one of them; here all three, side by side (the address and the code have no Details, the key and the long
 * error do).
 * Not the errors that draw their own line rather than a Field's (ShortcutField's, the device name's in Settings): they stay A. */

const LOOKS: { look: FieldErrorLook; name: string }[] = [
  { look: "text", name: "A · text under the control (today)" },
  { look: "alert", name: "B · compact inline Alert" },
  { look: "hybrid", name: "C · text, or the inline Alert where there are Details" },
];

/** The fields that refuse what was typed, as the app draws them (the words are the English catalogue's). */
function Specimens({ phone = false }: { phone?: boolean }) {
  return (
    <div className="catalogue-stack" style={{ gap: 24 }}>
      <div>
        <p className="catalogue-label">Pair a machine · its address</p>
        <Field label="Machine address" error="That is not an address. Write the machine's IP or name, like 192.168.1.20 or mac.example.">
          <Input defaultValue="mac example" placeholder="192.168.1.20 or https://mac.example" inputMode="url" spellCheck={false} />
        </Field>
      </div>
      <div>
        <p className="catalogue-label">Connect a provider · its key refused, the provider's words after, the raw reply behind Details</p>
        <Field label="API key"
          error={<>OpenAI didn't accept this key. Check you copied all of it.<span translate="no"> Incorrect API key provided: sk-bad-…0000.</span></>}
          errorDetails={"401 invalid_api_key\nIncorrect API key provided: sk-bad-…0000. You can find your API key at https://platform.openai.com/account/api-keys."}
          hint={<span style={{ display: "grid" }}><span>Kept in this browser, unencrypted.</span><span>Get a key at OpenAI</span></span>}>
          <Input type="password" defaultValue="sk-bad-key-0000" />
        </Field>
      </div>
      {!phone && <div>
        <p className="catalogue-label">Pair a machine · its code</p>
        <Field label="Pairing code" error="That's not a Sidevoice code. Codes start with SV1.">
          <Textarea minRows={2} defaultValue="hello, here is the code you asked for" spellCheck={false} />
        </Field>
      </div>}
      <div>
        <p className="catalogue-label">A long error, with a long raw text</p>
        <Field label="Machine address"
          error="Unencrypted http:// is only for addresses on a private network. Over the internet, https is required: write this one with https://."
          errorDetails={"address-insecure\nhttp://203.0.113.24:8768 is a public address; plain http to it would carry the one-time secret unencrypted, so nothing was sent."}
          hint="The machine's IP or name, like 192.168.1.20.">
          <Input defaultValue="http://203.0.113.24:8768" inputMode="url" spellCheck={false} />
        </Field>
      </div>
    </div>
  );
}

/** A, B and C side by side: at a dialog's width, then at a phone's (360). Open a Details to see each one's panel. */
export const SideBySide: Story = {
  name: "A/B/C · side by side",
  tags: ["!autodocs"],
  parameters: { catalogue: { width: 1240 } },
  render: () => (
    <div style={{ display: "grid", gap: 40 }}>
      {[false, true].map((phone) => (
        <div key={String(phone)} style={{ display: "grid", gridTemplateColumns: `repeat(${LOOKS.length}, ${phone ? "360px" : "minmax(0, 380px)"})`, gap: 40, alignItems: "start" }}>
          {LOOKS.map(({ look, name }) => (
            <section key={look} style={{ display: "grid", gap: 12, minWidth: 0 }}>
              <p className="catalogue-label" style={{ fontSize: "var(--sv-font-sm)", color: "var(--sv-text)" }}>{name}{phone ? " · phone, 360" : ""}</p>
              <FieldErrorLookScope look={look}><Specimens phone={phone} /></FieldErrorLookScope>
            </section>
          ))}
        </div>
      ))}
    </div>
  ),
};
