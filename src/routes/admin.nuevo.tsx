import { createFileRoute } from "@tanstack/react-router";
import { LocalEditor } from "@/components/local-editor";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/nuevo")({
  head: () =>
    pageHead("Crear local", "Creá una mini página y personalizá la experiencia de tu tarjeta NFC."),
  component: NewLocal,
});
function NewLocal() {
  return <LocalEditor />;
}
