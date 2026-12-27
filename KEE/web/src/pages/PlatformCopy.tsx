import { useState } from "react";
import { Button } from "../ui";
import { S } from "../i18n";
const t = S.platform;
export function Copy({ text }: { text: string }) {
  const [label, set] = useState(t.copy);
  return (
    <Button
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(t.copied);
        } catch {
          set(t.manual);
        }
        setTimeout(() => set(t.copy), 1800);
      }}
    >
      {label}
    </Button>
  );
}
