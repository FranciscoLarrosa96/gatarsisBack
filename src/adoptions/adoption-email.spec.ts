import "reflect-metadata";
import { validApplication } from "../../test/adoption-application.fixture";
import { escapeHtml, renderAdoptionEmail } from "./adoption-email";

describe("adoption email", () => {
  it("escapes every applicant value in HTML and provides plain text", () => {
    const application = { ...validApplication(), acceptedAt: "2026-12-03T15:30:00.000Z" };
    application.applicant.fullName = '<img src=x onerror="alert(1)"> & Ana';
    application.answers.adaptationResponse =
      "Línea uno\n<script>alert('x')</script>";

    const rendered = renderAdoptionEmail(application);

    expect(rendered.html).not.toContain("<img src=x");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; Ana",
    );
    expect(rendered.html).toContain(
      "&lt;script&gt;alert(&#039;x&#039;)&lt;/script&gt;",
    );
    expect(rendered.text).toContain("CONTACTO");
    expect(rendered.text).toContain("Salud y cuidados");
    expect(rendered.text).toContain("Línea uno");
  });

  it("includes the conditions and flags incompatibilities without adding inapplicable questions", () => {
    const application = {
      ...validApplication(),
      acceptedAt: "2026-12-03T15:30:00.000Z",
    };
    application.answers.exteriorAccess = "free";

    const rendered = renderAdoptionEmail(application);
    expect(rendered.text).toContain("RESPUESTAS PARA REVISAR");
    expect(rendered.text).toContain("Sí, tendrá acceso libre al exterior");
    expect(rendered.text).toContain(application.acceptedAt);
    expect(rendered.text).not.toContain("veterinario/a de cabecera");
  });

  it("escapes all HTML-sensitive characters", () => {
    expect(escapeHtml(`<&>"'`)).toBe("&lt;&amp;&gt;&quot;&#039;");
  });
});
