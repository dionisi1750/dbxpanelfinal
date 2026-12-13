import { createFileRoute } from "@tanstack/react-router";
import { QREditor } from "@/components/qr-editor";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/qr/nuevo")({
  validateSearch: (search: Record<string, unknown>): { localId?: string } =>
    typeof search["localId"] === "string" && search["localId"] ? { localId: search["localId"] } : {},
  head: () => pageHead("Crear QR", "Creá un QR dinámico con tu identidad."),
  component: NewQR,
});
function NewQR() {
  const { localId } = Route.useSearch();
  return <QREditor {...(localId ? { localId } : {})} />;
}
