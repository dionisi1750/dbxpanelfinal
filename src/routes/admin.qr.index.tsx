import { createFileRoute } from "@tanstack/react-router";
import { QRList } from "@/components/qr-list";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/qr/")({
  head: () => pageHead("QR dinámicos", "Creá QR que siempre apuntan al mismo enlace y cambiá el destino cuando quieras."),
  component: QRList,
});
