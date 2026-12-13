import { createFileRoute } from "@tanstack/react-router";
import { QREditor } from "@/components/qr-editor";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/qr/editar/$id")({
  head: () => pageHead("Editar QR", "Cambiá el destino o el diseño de tu QR dinámico."),
  component: EditQR,
});
function EditQR() {
  const { id } = Route.useParams();
  return <QREditor id={id} />;
}
