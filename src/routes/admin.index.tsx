import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/dashboard";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/")({
  head: () =>
    pageHead(
      "Mis locales",
      "Gestioná tus tarjetas NFC, mini páginas y conexiones desde un único lugar.",
    ),
  component: Dashboard,
});
