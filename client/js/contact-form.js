const ISSUE_ENDPOINT = 'https://github.com/Saintkirk/egc-ingenieria-dashboard-corporativo/issues/new';

export function buildIssueUrl({ category, title, description }) {
  const issue = new URL(ISSUE_ENDPOINT);
  const subject = String(title ?? '').trim();
  const kind = String(category ?? 'Consulta').trim();
  const detail = String(description ?? '').trim();

  issue.searchParams.set('title', `[${kind}] ${subject}`);
  issue.searchParams.set(
    'body',
    `## Detalle\n${detail}\n\n## Contexto\nEnviado desde la página de contacto del prototipo EGC Ingeniería.\n\nNo incluyas datos personales, contraseñas ni enlaces privados de Drive.`,
  );
  return issue.toString();
}

export function initContactForm(root = document, browser = window) {
  const form = root.querySelector('[data-contact-form]');
  if (!form) return;

  const status = root.querySelector('[data-contact-status]');
  const fallback = root.querySelector('[data-contact-fallback]');

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const values = new FormData(form);
    const issueUrl = buildIssueUrl({
      category: values.get('category'),
      title: values.get('title'),
      description: values.get('description'),
    });
    if (fallback) fallback.href = issueUrl;

    const draft = browser.open('about:blank', '_blank');
    if (!draft) {
      if (status) status.textContent = 'El navegador bloqueó la ventana. Usa el enlace directo a GitHub Issues; el borrador quedó preparado.';
      return;
    }

    draft.opener = null;
    draft.location.replace(issueUrl);
    if (status) status.textContent = 'Se abrió un borrador en GitHub. Revisa el contenido allí; no se publicó automáticamente.';
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  initContactForm();
}
