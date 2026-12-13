import { createFileRoute } from "@tanstack/react-router";
import { LocalEditor } from "@/components/local-editor";
import { pageHead } from "@/lib/meta";
export const Route = createFileRoute("/admin/editar/$id")({
  head: () =>
    pageHead("Editar local", "Personalizá los enlaces, la identidad y el diseño de tu local."),
  component: EditLocal,
});
function EditLocal() {
  const { id } = Route.useParams();
  return <LocalEditor id={id} />;
}
