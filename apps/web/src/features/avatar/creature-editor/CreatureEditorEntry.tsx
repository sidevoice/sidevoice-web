import { lazy, Suspense, useState } from "react";
import { Paintbrush } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { useVariant } from "../../../lib/variants";
import "./creature-editor-entry.css";

/* VARIANTS (sidevoice-web#643): the creature editor's door. The editor itself (CreatureEditor.tsx, its styles, the
 * catalogue tables it reads) is loaded the first time it is opened, and only with the preview's `creatureEditor` card
 * on: the app does not carry it otherwise. */
export const CREATURE_EDITOR = ["off", "on"] as const;

const CreatureEditor = lazy(() => import("./CreatureEditor").then((m) => ({ default: m.CreatureEditor })));
const OPEN = "Edit this creature";

/** The paint-brush in the stage tile's corner (with the card on) and the editor it opens. */
export function CreatureEditorEntry({ seed }: { seed: string }) {
  const on = useVariant("creatureEditor", CREATURE_EDITOR) === "on";
  const [open, setOpen] = useState(false);
  if (!on) return null;
  return (
    <>
      <Button variant="secondary" size="icon" className="creature-editor-open" aria-label={OPEN} title={OPEN} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Paintbrush size={16} strokeWidth={2.2} aria-hidden />
      </Button>
      {open && <Suspense fallback={null}><CreatureEditor seed={seed} onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
