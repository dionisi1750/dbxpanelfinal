import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { Dashboard } from "@/components/dashboard";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Mis locales",
      "Gestioná tus tarjetas NFC, mini páginas y conexiones desde un único lugar.",
    ),
  component: Index,
});
function Index() {
  return (
    <AppShell>
      <Dashboard />
    </AppShell>
  );
}
