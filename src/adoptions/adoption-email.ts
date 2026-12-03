import { ADOPTION_STEPS, ADOPTION_STEP_LABELS, answerLabel } from "./adoption-questionnaire";
import { CreateAdoptionApplicationDto } from "./adoption.dto";

type EmailRow = readonly [label: string, value: string];
type EmailSection = { title: string; rows: readonly EmailRow[] };

export const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character]!,
  );

type ExpandedApplication = Pick<CreateAdoptionApplicationDto, "applicant" | "answers" | "conditionsVersion"> & {
  acceptedAt: string;
};

const expandedSections = (application: ExpandedApplication): readonly EmailSection[] => {
  const { answers } = application;
  const flagged = ADOPTION_STEPS.flat().filter((question) =>
    question.flag?.includes(String(answers[question.key])),
  );
  return [
    ...ADOPTION_STEPS.map((questions, step) => ({
      title: ADOPTION_STEP_LABELS[step],
      rows: questions.flatMap((question): EmailRow[] => {
        const value = answers[question.key];
        return value === undefined ? [] : [[question.label, answerLabel(question, value)]];
      }),
    })),
    {
      title: "ACEPTACIÓN DE CONDICIONES",
      rows: [["Versión", application.conditionsVersion], ["Fecha (UTC)", application.acceptedAt]],
    },
    ...(flagged.length ? [{
      title: "RESPUESTAS PARA REVISAR",
      rows: flagged.map((question): EmailRow => [question.label, answerLabel(question, answers[question.key])]),
    }] : []),
  ];
};

const sectionsFor = (
  application: ExpandedApplication,
  catName?: string,
): readonly EmailSection[] => [

  ...(catName
    ? [{ title: "INTERÉS EN", rows: [["Michi", catName] as EmailRow] }]
    : []),
  {
    title: "CONTACTO",
    rows: [
      ["Nombre y apellido", application.applicant.fullName],
      ["Email", application.applicant.email],
      ["WhatsApp / teléfono", application.applicant.phone],
    ],
  },
  ...expandedSections(application),
];

export const renderAdoptionEmail = (
  application: ExpandedApplication,
  catName?: string,
): { html: string; text: string } => {
  const sections = sectionsFor(application, catName);
  const text = [
    "NUEVA SOLICITUD DE ADOPCIÓN",
    "",
    ...sections.flatMap((section) => [
      section.title,
      ...section.rows.map(([label, value]) => `${label}: ${value}`),
      "",
    ]),
  ].join("\n");

  const htmlSections = sections
    .map(
      (section) => `
        <section style="margin:0 0 24px">
          <h2 style="margin:0 0 10px;color:#6245a5;font:700 14px Arial,sans-serif;letter-spacing:.06em">${escapeHtml(section.title)}</h2>
          <table role="presentation" style="width:100%;border-collapse:collapse">
            ${section.rows
              .map(
                ([label, value]) => `
                  <tr>
                    <th style="width:42%;padding:9px 12px;border:1px solid #ded7ee;background:#f4f0fb;color:#4b4358;text-align:left;vertical-align:top;font:600 13px Arial,sans-serif">${escapeHtml(label)}</th>
                    <td style="padding:9px 12px;border:1px solid #ded7ee;color:#2a2438;vertical-align:top;font:14px/1.5 Arial,sans-serif">${escapeHtml(value).replace(/\r?\n/g, "<br>")}</td>
                  </tr>`,
              )
              .join("")}
          </table>
        </section>`,
    )
    .join("");

  return {
    text,
    html: `<!doctype html>
      <html lang="es">
        <body style="margin:0;padding:24px;background:#faf9f6">
          <main style="max-width:680px;margin:0 auto;padding:28px;border:1px solid #ded7ee;border-radius:20px;background:#fff">
            <p style="margin:0 0 6px;color:#7c5cc4;font:700 12px Arial,sans-serif;letter-spacing:.08em">GATARSIS ADOPCIONES</p>
            <h1 style="margin:0 0 28px;color:#2a2438;font:700 26px Arial,sans-serif">Nueva solicitud de adopción</h1>
            ${htmlSections}
          </main>
        </body>
      </html>`,
  };
};
