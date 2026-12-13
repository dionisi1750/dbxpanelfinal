import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MiniPage, googleReview } from "./mini-page";
import { emptyLocal } from "@/lib/api";
describe("Política de reseñas", () => {
  it("ofrece el destino de Google a todos, sin pasos previos de satisfacción", () => {
    render(
      <MiniPage
        local={{ ...emptyLocal(), nombre: "Prueba", review_url: "https://google.com/maps" }}
      />,
    );
    expect(screen.getByRole("link", { name: "Dejar una reseña en Google" })).toHaveAttribute(
      "href",
      "https://google.com/maps",
    );
  });
  it("usa el Place ID cuando no hay URL de reseña", () => {
    expect(googleReview({ review_url: "", place_id: "ChIJ123" })).toBe(
      "https://search.google.com/local/writereview?placeid=ChIJ123",
    );
  });
});
